"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Ban, CalendarDays, Download, Eye, MessageSquareWarning, SlidersHorizontal, Users, X } from "lucide-react";
import { staff, useQuery, errorMessage, type Page } from "../lib/api";
import { formatDate, formatMoney, bookingCurrency } from "../lib/format";
import { Alert, Badge, Btn, Card, Centered, DataTable, Input, PageHeader, Pager, RowActions, SearchInput, SegmentedControl, Select, Spinner, type Column } from "../components/ui";
import { BookingStatusBadge, PaymentStatusBadge } from "../components/badges";
import { useCan } from "../components/session";
import { type AnyB2BBooking, type BookingStatus, type PaymentStatus } from "../types";
import { ApproveDialog, AmendmentDialog, CancelDialog, ChangesDialog, RejectDialog, bookingRef } from "./bookingDialogs";
import { Needs, label, qkey, useDepartures, usePackageOptions, usePartnerOptions } from "./common";

type Tab = "PENDING_APPROVAL" | "CHANGES_REQUESTED" | "AMENDMENT_REQUESTED" | "ALL";
type QueueTab = Exclude<Tab, "ALL">;
type Kind = "BOOKING" | "CUSTOM";
type Dialog = { kind: "approve" | "reject" | "changes" | "amendment" | "cancel"; booking: AnyB2BBooking } | null;

const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: "PENDING_APPROVAL", label: "Needs approval", hint: "New bookings and custom requests waiting for a decision." },
  { id: "CHANGES_REQUESTED", label: "Waiting on agency", hint: "Sent back to the agency to fix. They reappear under Needs approval once resubmitted." },
  { id: "AMENDMENT_REQUESTED", label: "Amendment requests", hint: "Confirmed bookings where the agency asked to change dates, travellers or pax." },
  { id: "ALL", label: "All bookings", hint: "Search and filter every agency booking." },
];
const TAB_IDS = TABS.map((t) => t.id);
// Queues that only ever hold departure bookings: custom requests can't be sent back or amended.
const BOOKING_ONLY: Tab[] = ["CHANGES_REQUESTED", "AMENDMENT_REQUESTED"];

const COUNT_QUERIES: Record<QueueTab, Record<string, unknown>[]> = {
  PENDING_APPROVAL: [{ kind: "BOOKING", status: "PENDING_APPROVAL" }, { kind: "CUSTOM", status: "PENDING_APPROVAL" }],
  CHANGES_REQUESTED: [{ kind: "BOOKING", status: "CHANGES_REQUESTED" }],
  AMENDMENT_REQUESTED: [{ kind: "BOOKING", status: "AMENDMENT_REQUESTED" }],
};
// Queues that mean "staff must act" get a coloured count; "waiting on agency" stays neutral.
const COUNT_TONE: Partial<Record<Tab, string>> = { PENDING_APPROVAL: "bg-amber-100 text-amber-800", AMENDMENT_REQUESTED: "bg-violet-100 text-violet-800" };

const STATUSES: BookingStatus[] = ["PENDING_APPROVAL", "CHANGES_REQUESTED", "CONFIRMED", "AMENDMENT_REQUESTED", "COMPLETED", "CANCELLED"];
const PAYMENT_STATUSES: PaymentStatus[] = ["UNPAID", "PARTIALLY_PAID", "PAID", "PARTIALLY_REFUNDED", "REFUNDED"];
const PER_PAGE = [10, 25, 50];
const toOpts = (vals: readonly string[]) => vals.map((v) => ({ value: v, label: label(v) }));
const oneOf = <T extends string>(v: string | null, allowed: readonly T[]): T | "" => (v && (allowed as readonly string[]).includes(v) ? (v as T) : "");

/** Filter keys kept in the URL so a filtered view survives reloads, back navigation and sharing. */
type Key = "tab" | "kind" | "status" | "q" | "partner" | "package" | "departure" | "pay" | "from" | "to" | "page" | "per";
type Patch = Partial<Record<Key, string | number | null>>;

function useUrlFilters() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const get = (k: Key) => sp.get(k) ?? "";
  const set = (patch: Patch) => {
    const next = new URLSearchParams(sp.toString());
    // Any filter change sends you back to page 1 unless the patch sets the page itself.
    if (!("page" in patch)) next.delete("page");
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "" || v === undefined) next.delete(k);
      else next.set(k, String(v));
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  return { get, set };
}

export function BookingsOps() {
  return (
    <Needs perm="read:b2b_booking">
      <Suspense fallback={<Centered><Spinner /></Centered>}><Inner /></Suspense>
    </Needs>
  );
}

function Inner() {
  const canAct = useCan("update:b2b_booking");
  const router = useRouter();
  const url = useUrlFilters();

  const tab = (oneOf(url.get("tab"), TAB_IDS) || "PENDING_APPROVAL") as Tab;
  const bookingOnly = BOOKING_ONLY.includes(tab);
  const kind: Kind = bookingOnly ? "BOOKING" : (oneOf(url.get("kind"), ["BOOKING", "CUSTOM"] as const) || "BOOKING");
  const status = tab === "ALL" ? oneOf(url.get("status"), STATUSES) : tab;
  const paymentStatus = kind === "BOOKING" ? oneOf(url.get("pay"), PAYMENT_STATUSES) : "";
  const partnerId = url.get("partner");
  const packageId = url.get("package");
  const departureId = packageId ? url.get("departure") : "";
  const from = url.get("from");
  const to = url.get("to");
  const q = url.get("q");
  const page = Math.max(1, Number(url.get("page")) || 1);
  const perPage = PER_PAGE.includes(Number(url.get("per"))) ? Number(url.get("per")) : 25;

  // The search box is local so typing stays smooth; it reaches the URL (and the API) after a short pause.
  // Only adopt a URL value we didn't push ourselves (back button, chip removal), so in-flight typing is never overwritten.
  const [search, setSearch] = useState(q);
  const pushed = useRef(q);
  useEffect(() => { if (q !== pushed.current) { pushed.current = q; setSearch(q); } }, [q]);
  useEffect(() => {
    const next = search.trim();
    if (next === q) return;
    const t = setTimeout(() => { pushed.current = next; url.set({ q: next }); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const advancedCount = [partnerId, packageId, departureId, paymentStatus, from, to, tab === "ALL" ? status : ""].filter(Boolean).length;
  const [panelOpen, setPanelOpen] = useState(advancedCount > 0);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const partnerOptions = usePartnerOptions();
  const packageOptions = usePackageOptions();
  const departures = useDepartures(packageId);
  const departureOptions = (departures.data?.items ?? []).map((d) => ({ value: d.id, label: formatDate(d.departureDate) }));

  const filters = { partnerId, packageId, departureId, paymentStatus, from, to };
  const params = Object.fromEntries(Object.entries({ page, perPage, kind, status, q, ...filters }).filter(([, v]) => v !== "" && v !== undefined));
  const list = useQuery<Page<AnyB2BBooking>>(qkey("ops-bookings", params), () => staff.get<Page<AnyB2BBooking>>("bookings", params));
  const counts = useQuery<Record<QueueTab, number>>("ops-booking-counts", async () => {
    const entries = await Promise.all((Object.keys(COUNT_QUERIES) as QueueTab[]).map(async (t) => {
      const totals = await Promise.all(COUNT_QUERIES[t].map((c) => staff.get<Page<AnyB2BBooking>>("bookings", { page: 1, perPage: 1, ...c }).then((r) => r.meta.total)));
      return [t, totals.reduce((a, b) => a + b, 0)] as const;
    }));
    return Object.fromEntries(entries) as Record<QueueTab, number>;
  }, { refetchMs: 60_000 });
  const rows = list.data?.items ?? [];
  const meta = list.data?.meta;
  const done = () => { setDialog(null); list.reload(); counts.reload(); };

  const nameOf = (opts: { value: string; label: string }[], v: string) => opts.find((o) => o.value === v)?.label ?? "…";
  const chips = useMemo(() => {
    const c: { key: string; text: string; clear: Patch }[] = [];
    if (q) c.push({ key: "q", text: `“${q}”`, clear: { q: null } });
    if (tab === "ALL" && status) c.push({ key: "status", text: `Status: ${label(status)}`, clear: { status: null } });
    if (partnerId) c.push({ key: "partner", text: `Agency: ${nameOf(partnerOptions, partnerId)}`, clear: { partner: null } });
    if (packageId) c.push({ key: "package", text: `Package: ${nameOf(packageOptions, packageId)}`, clear: { package: null, departure: null } });
    if (departureId) c.push({ key: "departure", text: `Departure: ${nameOf(departureOptions, departureId)}`, clear: { departure: null } });
    if (paymentStatus) c.push({ key: "pay", text: `Payment: ${label(paymentStatus)}`, clear: { pay: null } });
    if (from || to) c.push({ key: "dates", text: `Created ${from ? formatDate(from) : "…"} – ${to ? formatDate(to) : "today"}`, clear: { from: null, to: null } });
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, tab, status, partnerId, packageId, departureId, paymentStatus, from, to, partnerOptions.length, packageOptions.length, departureOptions.length]);
  const clearAll = () => { setSearch(""); url.set({ q: null, status: null, partner: null, package: null, departure: null, pay: null, from: null, to: null }); };

  const exportCsv = async () => {
    setExporting(true);
    setExportError(null);
    const p = Object.fromEntries(Object.entries({ ...filters, status, from: from || "2000-01-01" }).filter(([, v]) => v)) as Record<string, string>;
    try { await staff.download("reports/bookings.csv", p, `b2b-bookings-${new Date().toISOString().slice(0, 10)}.csv`); }
    catch (e) { setExportError(errorMessage(e)); }
    finally { setExporting(false); }
  };

  const columns: Column<AnyB2BBooking>[] = [
    { key: "ref", header: "Reference", render: (b) => (
      <div>
        <p className="font-mono font-semibold text-neutral-900">{bookingRef(b)}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-neutral-500">{b.kind === "CUSTOM" && <Badge label="Custom" color="indigo" />}{formatDate(b.createdAt)}</p>
      </div>
    ) },
    { key: "partner", header: "Agency", render: (b) => <div className="min-w-[10rem]"><p className="font-medium text-neutral-900">{b.b2bPartner?.legalName ?? "—"}</p><p className="text-xs text-neutral-500">{b.b2bPartner?.partnerCode}</p></div> },
    { key: "pkg", header: "Package & travel", render: (b) => (
      <div className="min-w-[13rem] max-w-[22rem]">
        <p className="line-clamp-2 text-neutral-900">{b.package?.title ?? "—"}</p>
        <p className="mt-0.5 flex items-center gap-3 text-xs text-neutral-500"><span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" aria-hidden="true" />{formatDate(b.startDate)}</span><span className="inline-flex items-center gap-1"><Users className="size-3.5" aria-hidden="true" />{b.numberOfTraveller}</span></p>
      </div>
    ) },
    { key: "amount", header: "Amount", render: (b) => {
      if (!b.netPayable) return <span className="text-neutral-400">To be agreed</span>;
      if (b.kind !== "BOOKING") return <p className="font-medium text-neutral-900">{formatMoney(b.netPayable, bookingCurrency(b))}</p>;
      const pct = Math.min(100, Math.round((Number(b.amountPaid) / Math.max(Number(b.netPayable), 1)) * 100));
      return (
        <div className="min-w-[9rem]">
          <p className="font-medium text-neutral-900">{formatMoney(b.netPayable, bookingCurrency(b))}</p>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100" role="img" aria-label={`${pct}% paid`}><div className={`h-full rounded-full ${pct >= 100 ? "bg-green-500" : "bg-(--b2b-accent)"}`} style={{ width: `${pct}%` }} /></div>
          <p className="mt-1 text-xs text-neutral-500">{Number(b.outstanding) > 0 ? `${formatMoney(b.amountPaid, bookingCurrency(b))} paid · ${formatMoney(b.outstanding, bookingCurrency(b))} due` : `${formatMoney(b.amountPaid, bookingCurrency(b))} paid`}</p>
        </div>
      );
    } },
    { key: "status", header: "Status", render: (b) => <div className="flex flex-col items-start gap-1"><BookingStatusBadge status={b.b2bStatus} />{b.kind === "BOOKING" && <PaymentStatusBadge status={b.paymentStatus} />}</div> },
    { key: "act", header: "", render: (b) => {
      const pending = b.b2bStatus === "PENDING_APPROVAL";
      const amending = b.kind === "BOOKING" && b.b2bStatus === "AMENDMENT_REQUESTED";
      return (
        <div className="flex items-center justify-end gap-1.5">
          {canAct && pending && <Btn size="sm" onClick={(e) => { e.stopPropagation(); setDialog({ kind: "approve", booking: b }); }}>Approve</Btn>}
          {canAct && amending && <Btn size="sm" onClick={(e) => { e.stopPropagation(); setDialog({ kind: "amendment", booking: b }); }}>Review</Btn>}
          <RowActions actions={[
            { label: "View details", icon: Eye, href: `/b2b/ops/bookings/${b.id}` },
            { label: "Request changes", icon: MessageSquareWarning, hidden: !(canAct && pending && b.kind === "BOOKING"), onClick: () => setDialog({ kind: "changes", booking: b }) },
            { label: "Reject", icon: X, tone: "danger", hidden: !(canAct && (pending || b.b2bStatus === "CHANGES_REQUESTED")), onClick: () => setDialog({ kind: "reject", booking: b }) },
            { label: "Cancel booking", icon: Ban, tone: "danger", hidden: !(canAct && b.kind === "BOOKING" && (b.b2bStatus === "CONFIRMED" || amending)), onClick: () => setDialog({ kind: "cancel", booking: b }) },
          ]} />
        </div>
      );
    } },
  ];

  const activeTab = TABS.find((t) => t.id === tab)!;
  const emptyText = chips.length ? "No bookings match these filters" : tab === "ALL" ? "No bookings yet" : "Nothing waiting here. You're all caught up.";

  return (
    <div className="space-y-5">
      <PageHeader
        title="B2B bookings"
        subtitle="Review, approve and manage agency bookings."
        action={<Btn size="sm" variant="outline" loading={exporting} disabled={kind === "CUSTOM"} title={kind === "CUSTOM" ? "Export covers departure bookings only" : "Download the bookings matching the current filters"} onClick={exportCsv}><Download className="size-4" aria-hidden="true" />Export CSV</Btn>}
      />
      {exportError && <Alert variant="error" onClose={() => setExportError(null)}>{exportError}</Alert>}

      <Card className="overflow-hidden">
        {/* Queue tabs */}
        <div role="tablist" aria-label="Booking queues" className="flex overflow-x-auto border-b border-(--b2b-hairline) px-2">
          {TABS.map((t) => {
            const active = tab === t.id;
            const n = t.id === "ALL" ? undefined : counts.data?.[t.id];
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => url.set({ tab: t.id === "PENDING_APPROVAL" ? null : t.id, status: null })}
                className={`relative -mb-px flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--b2b-accent) ${active ? "border-(--b2b-accent) text-neutral-900" : "border-transparent text-neutral-500 hover:border-neutral-300 hover:text-neutral-800"}`}
              >
                {t.label}
                {n !== undefined && <span className={`min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums ${n > 0 && COUNT_TONE[t.id] ? COUNT_TONE[t.id] : "bg-neutral-100 text-neutral-600"}`}>{n}</span>}
              </button>
            );
          })}
        </div>

        <div className="space-y-3 p-4">
          <p className="text-xs text-neutral-500">{activeTab.hint}</p>

          {/* Primary toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput className="min-w-[14rem] flex-1" value={search} onChange={setSearch} label="Search bookings" placeholder="Search by BA number, lead name or email…" />
            {!bookingOnly && (
              <SegmentedControl<Kind> label="Booking type" value={kind} onChange={(v) => url.set({ kind: v === "BOOKING" ? null : v, pay: null })} options={[{ value: "BOOKING", label: "Departures" }, { value: "CUSTOM", label: "Custom requests" }]} />
            )}
            <Btn variant={panelOpen || advancedCount ? "secondary" : "outline"} size="sm" aria-expanded={panelOpen} aria-controls="booking-filters" onClick={() => setPanelOpen((o) => !o)}>
              <SlidersHorizontal className="size-4" aria-hidden="true" />Filters
              {advancedCount > 0 && <span className="rounded-full bg-(--b2b-accent) px-1.5 text-xs font-semibold text-white tabular-nums">{advancedCount}</span>}
            </Btn>
          </div>

          {/* Advanced filters */}
          {panelOpen && (
            <div id="booking-filters" className="grid gap-3 rounded-xl border border-(--b2b-hairline) bg-neutral-50/60 p-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <Select label="Agency" value={partnerId} placeholder="All agencies" options={partnerOptions} onChange={(e) => url.set({ partner: e.target.value })} />
              <Select label="Package" value={packageId} placeholder="All packages" options={packageOptions} onChange={(e) => url.set({ package: e.target.value, departure: null })} />
              <Select label="Departure" value={departureId} disabled={!packageId} placeholder={packageId ? "All departures" : "Choose a package first"} options={departureOptions} onChange={(e) => url.set({ departure: e.target.value })} />
              {tab === "ALL" && <Select label="Booking status" value={status} placeholder="Any status" options={toOpts(STATUSES)} onChange={(e) => url.set({ status: e.target.value })} />}
              {kind === "BOOKING" && <Select label="Payment" value={paymentStatus} placeholder="Any payment status" options={toOpts(PAYMENT_STATUSES)} onChange={(e) => url.set({ pay: e.target.value })} />}
              <Input label="Created from" type="date" value={from} max={to || undefined} onChange={(e) => url.set({ from: e.target.value })} />
              <Input label="Created to" type="date" value={to} min={from || undefined} onChange={(e) => url.set({ to: e.target.value })} />
            </div>
          )}

          {/* Active filter chips */}
          {chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
              {chips.map((c) => (
                <span key={c.key} className="inline-flex max-w-full items-center gap-1 rounded-full border border-(--b2b-hairline) bg-white py-1 pl-3 pr-1 text-xs text-neutral-700">
                  <span className="truncate">{c.text}</span>
                  <button type="button" aria-label={`Remove filter ${c.text}`} onClick={() => { if (c.key === "q") setSearch(""); url.set(c.clear); }} className="rounded-full p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"><X className="size-3.5" aria-hidden="true" /></button>
                </span>
              ))}
              <button type="button" onClick={clearAll} className="text-xs font-medium text-(--b2b-accent) hover:underline">Clear all</button>
            </div>
          )}
        </div>
      </Card>

      {list.error && <Alert variant="error">{list.error}</Alert>}
      <DataTable columns={columns} rows={rows} loading={list.loading} empty={emptyText} emptyAction={chips.length ? <Btn size="sm" variant="outline" onClick={clearAll}>Clear filters</Btn> : undefined} onRowClick={(b) => router.push(`/b2b/ops/bookings/${b.id}`)} />
      {meta && <Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={perPage} onChange={(p) => url.set({ page: p > 1 ? p : null })} onPerPageChange={(n) => url.set({ per: n === 25 ? null : n })} />}

      {dialog?.kind === "approve" && <ApproveDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
      {dialog?.kind === "changes" && <ChangesDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
      {dialog?.kind === "reject" && <RejectDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
      {dialog?.kind === "amendment" && dialog.booking.kind === "BOOKING" && <AmendmentDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
      {dialog?.kind === "cancel" && <CancelDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
    </div>
  );
}
