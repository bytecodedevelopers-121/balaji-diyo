import { useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { Alert } from "@/components/ui/Alert";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { formatMoney } from "@/components/b2b/b2b-helpers";
import { PATHS } from "@/constants/PATHS";
import { useB2BOverview } from "@/hooks/queries/useB2B";
import { getDetailedErrorMessage } from "@/lib/apiError";
import { formatDate } from "@/lib/formatDate";
import type { ReportOverview } from "@/types/b2b";

const iso = (d: Date) => d.toISOString().slice(0, 10);

function Tile({ label, value, note, tone = "gray" }: { label: string; value: string; note?: string; tone?: "gray" | "blue" | "green" | "amber" | "red" }) {
  const tones = { gray: "border-gray-200 bg-white", blue: "border-blue-100 bg-blue-50/50", green: "border-green-100 bg-green-50/50", amber: "border-amber-100 bg-amber-50/50", red: "border-red-100 bg-red-50/60" };
  return <div className={`rounded-xl border p-4 ${tones[tone]}`}><p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p><p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>{note && <p className="mt-1 text-xs text-gray-500">{note}</p>}</div>;
}

export default function B2BOverviewPage() {
  const [from, setFrom] = useState(() => iso(new Date(Date.now() - 90 * 86_400_000)));
  const [to, setTo] = useState(() => iso(new Date()));
  const { data, isLoading, error } = useB2BOverview({ from, to });
  const o: ReportOverview | undefined = data?.data;
  const count = (s: string) => o?.bookings.find((b) => b.status === s)?.count ?? 0;
  const live = ["CONFIRMED", "PENDING_PAYMENT", "AMENDMENT_REQUESTED", "COMPLETED"].reduce((n, s) => n + count(s), 0);
  const pax = (o?.bookings ?? []).filter((b) => ["CONFIRMED", "PENDING_PAYMENT", "AMENDMENT_REQUESTED", "COMPLETED"].includes(b.status ?? "")).reduce((n, b) => n + b.travellers, 0);

  const cols: DataTableColumn<ReportOverview["topPartners"][number]>[] = [
    { key: "a", header: "Agency", render: (t) => <div>{t.partnerId ? <Link className="font-medium text-blue-700 hover:underline" to={`/b2b/partners/${t.partnerId}`}>{t.legalName}</Link> : t.legalName}<p className="text-xs text-gray-500">{t.partnerCode}</p></div> },
    { key: "b", header: "Bookings", render: (t) => t.bookings },
    { key: "p", header: "Pilgrims", render: (t) => t.travellers },
    { key: "n", header: "Net value", render: (t) => formatMoney(t.netPayable, "USD") },
    { key: "pd", header: "Paid", render: (t) => formatMoney(t.paid, "USD") },
    { key: "o", header: "Outstanding", render: (t) => <span className={Number(t.outstanding) > 0 ? "font-medium text-amber-700" : ""}>{formatMoney(t.outstanding, "USD")}</span> },
  ];

  return (
    <div>
      <PageHeader title="B2B overview" />
      <div className="mb-4 grid max-w-md grid-cols-2 gap-3">
        <Input label="From" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
      </div>
      {error && <Alert variant="error" message={getDetailedErrorMessage(error)} />}
      {isLoading || !o ? <div className="flex justify-center py-16"><Spinner /></div> : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Collected" tone="green" value={formatMoney(o.money.collected, "USD")} note="Payments received minus refunds, in this period" />
            <Tile label="Receivable" tone="amber" value={formatMoney(o.money.receivable, "USD")} note="Still owed on open bookings (all dates)" />
            <Tile label="Overdue" tone={o.money.overdueBookings > 0 ? "red" : "gray"} value={formatMoney(o.money.overdue, "USD")} note={`${o.money.overdueBookings} booking${o.money.overdueBookings === 1 ? "" : "s"} past their balance date`} />
            <Link to={PATHS.B2B_PAYMENT_PROOFS} className="block"><Tile label="Waiting for you" tone="blue" value={String(o.money.awaitingVerification.count)} note={`${formatMoney(o.money.awaitingVerification.amount, "USD")} of payments to verify`} /></Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Agencies" value={String((o.partners.ACTIVE ?? 0))} note={`${o.partners.PENDING_KYC ?? 0} applications · ${o.partners.SUSPENDED ?? 0} suspended`} />
            <Tile label="Bookings" value={String(live)} note={`${pax} pilgrims · ${count("PENDING_APPROVAL")} awaiting approval`} />
            <Tile label="Awaiting advance" value={String(count("PENDING_PAYMENT"))} note="Seats reserved, advance not yet paid" />
            <Tile label="Cancelled / expired" value={String(count("CANCELLED") + count("EXPIRED"))} />
          </div>
          <PageCard>
            <h2 className="mb-3 font-semibold text-gray-900">Top agencies</h2>
            <DataTable columns={cols} data={o.topPartners} emptyMessage="No bookings in this period" />
          </PageCard>
          <PageCard>
            <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold text-gray-900">Departure fill</h2><Link className="text-sm text-blue-700 hover:underline" to={PATHS.B2B_DEPARTURES}>All departures &amp; manifests →</Link></div>
            {o.departureFill.length === 0 ? <p className="text-sm text-gray-500">No upcoming departures with a seat limit.</p> : (
              <ul className="space-y-3">
                {o.departureFill.map((d) => {
                  const total = d.totalSeats ?? 0;
                  const pct = total ? Math.min(100, Math.round(((d.booked + d.held) / total) * 100)) : 0;
                  return (
                    <li key={d.id}>
                      <div className="mb-1 flex justify-between text-sm"><span className="text-gray-900">{d.packageTitle} · {formatDate(d.departureDate)}</span><span className="text-gray-600">{d.booked} booked{d.held > 0 ? ` + ${d.held} held` : ""} / {total}</span></div>
                      <div className="h-2 rounded-full bg-gray-100"><div className={`h-2 rounded-full ${pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-blue-500"}`} style={{ width: `${pct}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
            )}
          </PageCard>
        </div>
      )}
    </div>
  );
}
