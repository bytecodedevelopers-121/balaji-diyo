"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarDays, RotateCcw, Users } from "lucide-react";
import { staff, useQuery, type Page } from "../lib/api";
import { formatDate, formatMoney, bookingCurrency } from "../lib/format";
import { Alert, Badge, Btn, Card, DataTable, Input, PageHeader, Pager, Select, type Column } from "../components/ui";
import { BookingStatusBadge } from "../components/badges";
import type { BookingStatus } from "../types";
import { Needs, PackageSelect, PartnerSelect, qkey, usePage } from "./common";

interface AgencyRow { id: string; partnerCode: string; legalName: string; tradeName: string | null; country: string; city: string | null; nextTravelDate: string; bookingCount: number; travellerCount: number }
interface BookingRow {
  kind: "BOOKING" | "CUSTOM"; id: string; reference: string; startDate: string; endDate: string | null; pax: number; status: BookingStatus;
  netPayable: string | null; currency: string; leadClient: string | null; package: { id: string; title: string; destination: { id: string; title: string } } | null;
}
interface AgencyBookings extends Page<BookingRow> { partner: { id: string; partnerCode: string; legalName: string } }

const daysUntil = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
const when = (iso: string) => { const n = daysUntil(iso); return n <= 0 ? "Today / started" : n === 1 ? "Tomorrow" : `In ${n} days`; };

export function BookingDashboard() {
  return <Needs perm="read:b2b_booking"><Inner /></Needs>;
}

function Inner() {
  const router = useRouter();
  const agencyPage = usePage();
  const [bookingPage, setBookingPage] = useState(1);
  const [destinationId, setDestinationId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [includePast, setIncludePast] = useState(false);
  const [selected, setSelected] = useState<string>("");

  const filters = { destinationId, packageId, partnerId, from, to, ...(includePast ? { includePast: true } : {}) };
  const destinations = useQuery<{ id: string; title: string }[]>("dash-destinations", () => staff.get("booking-dashboard/destinations"));
  const agencies = useQuery<Page<AgencyRow>>(qkey("dash-agencies", { ...filters, page: agencyPage.page }), () => staff.get("booking-dashboard/agencies", { ...filters, page: agencyPage.page, perPage: 12 }));
  const bookings = useQuery<AgencyBookings>(selected ? qkey("dash-bookings", { ...filters, selected, bookingPage }) : null, () => staff.get(`booking-dashboard/agencies/${selected}/bookings`, { destinationId, packageId, from, to, ...(includePast ? { includePast: true } : {}), page: bookingPage, perPage: 10 }));

  const rows = agencies.data?.items ?? [];
  // Keep the selection valid: default to the nearest agency, drop it when filters remove it.
  useEffect(() => {
    if (agencies.loading || !agencies.data) return;
    if (selected && !rows.some((r) => r.id === selected) && partnerId !== selected) setSelected(rows[0]?.id ?? "");
    else if (!selected && rows[0]) setSelected(rows[0].id);
  }, [agencies.loading, agencies.data, rows, selected, partnerId]);

  const change = (fn: () => void) => { fn(); agencyPage.reset(); setBookingPage(1); };
  const active = !!(destinationId || packageId || partnerId || from || to || includePast);
  const clear = () => change(() => { setDestinationId(""); setPackageId(""); setPartnerId(""); setFrom(""); setTo(""); setIncludePast(false); });

  const columns: Column<BookingRow>[] = [
    { key: "ref", header: "Booking", render: (b) => <div><p className="font-mono font-semibold text-neutral-900">{b.reference}</p>{b.kind === "CUSTOM" && <Badge label="Custom" color="indigo" />}</div> },
    { key: "pkg", header: "Package", render: (b) => <div className="min-w-[12rem]"><p className="text-neutral-900">{b.package?.title ?? "—"}</p><p className="text-xs text-neutral-500">{b.package?.destination.title}</p></div> },
    { key: "dates", header: "Travel", render: (b) => <div className="whitespace-nowrap"><p className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" aria-hidden="true" />{formatDate(b.startDate)}{b.endDate ? ` – ${formatDate(b.endDate)}` : ""}</p><p className="text-xs text-neutral-500">{when(b.startDate)}</p></div> },
    { key: "clients", header: "Clients", render: (b) => <div><p className="inline-flex items-center gap-1"><Users className="size-3.5" aria-hidden="true" />{b.pax}</p><p className="text-xs text-neutral-500">{b.leadClient ?? "—"}</p></div> },
    { key: "amount", header: "Amount", render: (b) => (b.netPayable ? formatMoney(b.netPayable, bookingCurrency(b)) : <span className="text-neutral-400">To be agreed</span>) },
    { key: "status", header: "Status", render: (b) => <BookingStatusBadge status={b.status} /> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Booking dashboard" subtitle="Agencies ordered by their nearest upcoming travel date. Select an agency to inspect its bookings and client details." />

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <PartnerSelect aria-label="Agency" placeholder="All agencies" value={partnerId} onChange={(e) => change(() => { setPartnerId(e.target.value); setSelected(e.target.value); })} />
          <Select aria-label="Destination" value={destinationId} placeholder="All destinations" options={(destinations.data ?? []).map((d) => ({ value: d.id, label: d.title }))} onChange={(e) => change(() => setDestinationId(e.target.value))} />
          <PackageSelect aria-label="Package" placeholder="All packages" value={packageId} onChange={(e) => change(() => setPackageId(e.target.value))} />
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" checked={includePast} onChange={(e) => change(() => setIncludePast(e.target.checked))} /> Include past travel</label>
            <Btn variant="ghost" size="sm" disabled={!active} onClick={clear}><RotateCcw className="size-4" aria-hidden="true" />Clear</Btn>
          </div>
          <Input aria-label="Travel from" type="date" value={from} max={to || undefined} onChange={(e) => change(() => setFrom(e.target.value))} />
          <Input aria-label="Travel to" type="date" value={to} min={from || undefined} onChange={(e) => change(() => setTo(e.target.value))} />
        </div>
        <p className="mt-2 text-xs text-neutral-500">Dates filter the travel start date. Without a date range, only upcoming travel is shown. Cancelled bookings are hidden.</p>
      </Card>

      {(agencies.error || bookings.error) && <Alert variant="error">{agencies.error ?? bookings.error}</Alert>}

      <div className="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div>
          <Card className="p-0">
            <h2 className="border-b border-(--b2b-hairline) px-4 py-3 text-sm font-semibold text-neutral-900">Agencies{agencies.data ? ` (${agencies.data.meta.total})` : ""}</h2>
            {agencies.loading && <p className="p-4 text-sm text-neutral-500">Loading…</p>}
            {!agencies.loading && rows.length === 0 && <p className="p-4 text-sm text-neutral-500">{active ? "No agencies match these filters" : "No upcoming bookings"}</p>}
            <ul className="divide-y divide-(--b2b-hairline)">
              {rows.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => { setSelected(a.id); setBookingPage(1); }} aria-current={selected === a.id} className={`w-full px-4 py-3 text-left hover:bg-neutral-50 ${selected === a.id ? "bg-(--b2b-accent)/5" : ""}`}>
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-medium text-neutral-900">{a.legalName}</span>
                      <span className="whitespace-nowrap text-xs font-semibold text-(--b2b-accent)">{formatDate(a.nextTravelDate)}</span>
                    </span>
                    <span className="mt-0.5 flex justify-between text-xs text-neutral-500"><span>{a.partnerCode} · {a.city ? `${a.city}, ` : ""}{a.country}</span><span>{when(a.nextTravelDate)}</span></span>
                    <span className="mt-0.5 block text-xs text-neutral-500">{a.bookingCount} booking{a.bookingCount === 1 ? "" : "s"} · {a.travellerCount} client{a.travellerCount === 1 ? "" : "s"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          {agencies.data && <Pager page={agencies.data.meta.currentPage} totalPages={agencies.data.meta.totalPages} total={agencies.data.meta.total} perPage={agencies.data.meta.perPage} onChange={agencyPage.setPage} />}
        </div>

        <div className="min-w-0 space-y-3">
          {selected ? (
            <>
              <h2 className="font-semibold text-neutral-900">{bookings.data ? `${bookings.data.partner.legalName} · bookings` : "Bookings"}</h2>
              <DataTable columns={columns} rows={bookings.data?.items ?? []} loading={bookings.loading} empty="No bookings match these filters" onRowClick={(b) => router.push(`/b2b/ops/bookings/${b.id}`)} />
              {bookings.data && <Pager page={bookings.data.meta.currentPage} totalPages={bookings.data.meta.totalPages} total={bookings.data.meta.total} perPage={bookings.data.meta.perPage} onChange={setBookingPage} />}
              <p className="text-xs text-neutral-500">Open a booking to see its package, dates and every client&apos;s details.</p>
            </>
          ) : <Card><p className="text-sm text-neutral-500">Select an agency to see its bookings.</p></Card>}
        </div>
      </div>
    </div>
  );
}
