"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, CalendarDays, Download, Eye, MessageSquareWarning, RotateCcw, Users, X } from "lucide-react";
import { staff, useQuery, errorMessage, type Page } from "../lib/api";
import { formatDate, formatMoney } from "../lib/format";
import { Alert, Badge, Btn, Card, DataTable, Input, PageHeader, Pager, RowActions, SearchInput, Select, type Column } from "../components/ui";
import { BookingStatusBadge, PaymentStatusBadge } from "../components/badges";
import { useCan } from "../components/session";
import { type AnyB2BBooking, type BookingStatus, type PaymentStatus } from "../types";
import { ApproveDialog, AmendmentDialog, CancelDialog, ChangesDialog, RejectDialog, bookingRef } from "./bookingDialogs";
import { Needs, PackageSelect, PartnerSelect, qkey, useDepartures, usePage } from "./common";

type Tab = "PENDING_APPROVAL" | "CHANGES_REQUESTED" | "AMENDMENT_REQUESTED" | "ALL";
type Dialog = { kind: "approve" | "reject" | "changes" | "amendment" | "cancel"; booking: AnyB2BBooking } | null;

const TABS: { id: Tab; label: string }[] = [
  { id: "PENDING_APPROVAL", label: "Pending approval" },
  { id: "CHANGES_REQUESTED", label: "Waiting for agency" },
  { id: "AMENDMENT_REQUESTED", label: "Amendments" },
  { id: "ALL", label: "All bookings" },
];
const ref = bookingRef;
const opts = (vals: readonly string[]) => vals.map((s) => ({ value: s, label: s.replace(/_/g, " ").toLowerCase() }));

export function BookingsOps() {
  return <Needs perm="read:b2b_booking"><Inner /></Needs>;
}

type QueueTab = Exclude<Tab, "ALL">;
// What each queue counts. Pending approval spans departure bookings and custom requests; the rest are departure bookings.
const COUNT_QUERIES: Record<QueueTab, Record<string, unknown>[]> = {
  PENDING_APPROVAL: [{ kind: "BOOKING", status: "PENDING_APPROVAL" }, { kind: "CUSTOM", status: "PENDING_APPROVAL" }],
  CHANGES_REQUESTED: [{ kind: "BOOKING", status: "CHANGES_REQUESTED" }],
  AMENDMENT_REQUESTED: [{ kind: "BOOKING", status: "AMENDMENT_REQUESTED" }],
};
const QUEUE_HINT: Record<Tab, string> = {
  PENDING_APPROVAL: "Needs a decision",
  CHANGES_REQUESTED: "With the agency",
  AMENDMENT_REQUESTED: "Agency change requests",
  ALL: "Every booking",
};
// Tiles with something waiting get a coloured count so the desk sees where to look first.
const COUNT_TONE: Partial<Record<Tab, string>> = { PENDING_APPROVAL: "bg-amber-100 text-amber-800", AMENDMENT_REQUESTED: "bg-violet-100 text-violet-800" };

function Inner() {
  const canAct = useCan("update:b2b_booking");
  const router = useRouter();
  const { page, setPage, reset } = usePage();
  const [tab, setTab] = useState<Tab>("PENDING_APPROVAL");
  const [kind, setKind] = useState<"BOOKING" | "CUSTOM">("BOOKING");
  const [status, setStatus] = useState<BookingStatus | "">("");
  const [q, setQ] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [departureId, setDepartureId] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const departures = useDepartures(packageId);

  const effectiveStatus = tab === "ALL" ? status || undefined : tab;
  const effectiveKind = tab === "ALL" || tab === "PENDING_APPROVAL" ? kind : "BOOKING";
  const params = {
    page, perPage: 15, kind: effectiveKind, status: effectiveStatus, q: q || undefined,
    ...(tab === "ALL" ? { partnerId, packageId, departureId, paymentStatus, from, to } : {}),
  };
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

  const filtersActive = !!(q || status || partnerId || packageId || departureId || paymentStatus || from || to);
  const clearFilters = () => { setQ(""); setStatus(""); setPartnerId(""); setPackageId(""); setDepartureId(""); setPaymentStatus(""); setFrom(""); setTo(""); reset(); };

  const columns: Column<AnyB2BBooking>[] = [
    { key: "ref", header: "Reference", render: (b) => (
      <div>
        <p className="font-mono font-semibold text-neutral-900">{ref(b)}</p>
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
      if (b.kind !== "BOOKING") return <p className="font-medium text-neutral-900">{formatMoney(b.netPayable)}</p>;
      const pct = Math.min(100, Math.round((Number(b.amountPaid) / Math.max(Number(b.netPayable), 1)) * 100));
      return (
        <div className="min-w-[9rem]">
          <p className="font-medium text-neutral-900">{formatMoney(b.netPayable)}</p>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100" role="img" aria-label={`${pct}% paid`}><div className={`h-full rounded-full ${pct >= 100 ? "bg-green-500" : "bg-(--b2b-accent)"}`} style={{ width: `${pct}%` }} /></div>
          <p className="mt-1 text-xs text-neutral-500">{Number(b.outstanding) > 0 ? `${formatMoney(b.amountPaid)} paid · ${formatMoney(b.outstanding)} due` : `${formatMoney(b.amountPaid)} paid`}</p>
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

  const emptyText = filtersActive ? "No bookings match these filters" : tab === "ALL" ? "No bookings yet" : "Nothing waiting here";

  return (
    <div className="space-y-5">
      <PageHeader
        title="B2B bookings"
        subtitle="Review, approve and manage agency bookings."
        action={<Btn size="sm" variant="outline" onClick={() => staff.download("reports/bookings.csv", { from: "2000-01-01", ...(effectiveStatus ? { status: effectiveStatus } : {}) }, `b2b-bookings-${new Date().toISOString().slice(0, 10)}.csv`).catch((e) => setExportError(errorMessage(e)))}><Download className="size-4" aria-hidden="true" />Export CSV</Btn>}
      />
      {exportError && <Alert variant="error" onClose={() => setExportError(null)}>{exportError}</Alert>}

      <div role="tablist" aria-label="Booking queues" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {TABS.map((t) => {
          const active = tab === t.id;
          const n = t.id === "ALL" ? undefined : counts.data?.[t.id];
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => { setTab(t.id); reset(); }}
              className={`rounded-xl border p-3.5 text-left transition-colors ${active ? "border-(--b2b-accent) bg-(--b2b-accent)/5 ring-1 ring-(--b2b-accent)" : "border-(--b2b-hairline) bg-white hover:border-neutral-300 hover:bg-neutral-50"}`}
            >
              <span className="flex items-start justify-between gap-2">
                <span className={`text-sm font-medium ${active ? "text-neutral-900" : "text-neutral-700"}`}>{t.label}</span>
                {n !== undefined && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${n > 0 && COUNT_TONE[t.id] ? COUNT_TONE[t.id] : "bg-neutral-100 text-neutral-600"}`}>{n}</span>}
              </span>
              <span className="mt-1 block text-xs text-neutral-500">{QUEUE_HINT[t.id]}</span>
            </button>
          );
        })}
      </div>

      <Card className="space-y-3 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))_auto]">
          <SearchInput value={q} onChange={(v) => { setQ(v); reset(); }} placeholder="Search BA number, name, email…" />
          <Select aria-label="Type" value={effectiveKind} disabled={tab !== "ALL" && tab !== "PENDING_APPROVAL"} options={[{ value: "BOOKING", label: "Departure bookings" }, { value: "CUSTOM", label: "Custom requests" }]} onChange={(e) => { setKind(e.target.value as "BOOKING" | "CUSTOM"); reset(); }} />
          {tab === "ALL"
            ? <Select aria-label="Status" value={status} placeholder="All statuses" options={opts(["PENDING_APPROVAL", "CHANGES_REQUESTED", "CONFIRMED", "AMENDMENT_REQUESTED", "COMPLETED", "CANCELLED"])} onChange={(e) => { setStatus(e.target.value as BookingStatus | ""); reset(); }} />
            : <div className="hidden lg:block" />}
          <Btn variant="ghost" size="sm" disabled={!filtersActive} onClick={clearFilters}><RotateCcw className="size-4" aria-hidden="true" />Clear</Btn>
        </div>
        {tab === "ALL" && (
          <div className="grid gap-3 border-t border-(--b2b-hairline) pt-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            <PartnerSelect aria-label="Agency" placeholder="All agencies" value={partnerId} onChange={(e) => { setPartnerId(e.target.value); reset(); }} />
            <PackageSelect aria-label="Package" placeholder="All packages" value={packageId} onChange={(e) => { setPackageId(e.target.value); setDepartureId(""); reset(); }} />
            <Select aria-label="Departure" value={departureId} disabled={!packageId} placeholder={packageId ? "All departures" : "Pick a package first"} options={(departures.data?.items ?? []).map((d) => ({ value: d.id, label: formatDate(d.departureDate) }))} onChange={(e) => { setDepartureId(e.target.value); reset(); }} />
            <Select aria-label="Payment status" value={paymentStatus} placeholder="Any payment status" options={opts(["UNPAID", "PARTIALLY_PAID", "PAID", "PARTIALLY_REFUNDED", "REFUNDED"])} onChange={(e) => { setPaymentStatus(e.target.value as PaymentStatus | ""); reset(); }} />
            <Input aria-label="Created from" type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); reset(); }} />
            <Input aria-label="Created to" type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); reset(); }} />
          </div>
        )}
      </Card>

      {list.error && <Alert variant="error">{list.error}</Alert>}
      <DataTable columns={columns} rows={rows} loading={list.loading} empty={emptyText} onRowClick={(b) => router.push(`/b2b/ops/bookings/${b.id}`)} />
      {meta && <Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={setPage} />}

      {dialog?.kind === "approve" && <ApproveDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
      {dialog?.kind === "changes" && <ChangesDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
      {dialog?.kind === "reject" && <RejectDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
      {dialog?.kind === "amendment" && dialog.booking.kind === "BOOKING" && <AmendmentDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
      {dialog?.kind === "cancel" && <CancelDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
    </div>
  );
}
