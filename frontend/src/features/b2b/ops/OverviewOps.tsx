"use client";

import Link from "next/link";
import { useState } from "react";
import { staff, useQuery } from "../lib/api";
import { formatDate, formatMoney } from "../lib/format";
import { Alert, Card, Centered, DataTable, Input, PageHeader, Panel, Spinner, StatCard, type Column } from "../components/ui";
import { BarsChart } from "../components/charts";
import type { ReportOverview } from "../types";
import { Needs, daysAgo, isoDay } from "./common";

const LIVE = ["CONFIRMED", "PENDING_PAYMENT", "AMENDMENT_REQUESTED", "COMPLETED"];

export function OverviewOps() { return <Needs perm="read:b2b_finance"><Inner /></Needs>; }

function Inner() {
  const [from, setFrom] = useState(() => daysAgo(90));
  const [to, setTo] = useState(() => isoDay(new Date()));
  const { data: o, error } = useQuery<ReportOverview>(`ops-overview:${from}:${to}`, () => staff.get<ReportOverview>("reports/overview", { from, to }));
  const count = (s: string) => o?.bookings.find((b) => b.status === s)?.count ?? 0;
  const live = LIVE.reduce((n, s) => n + count(s), 0);
  const pax = (o?.bookings ?? []).filter((b) => LIVE.includes(b.status ?? "")).reduce((n, b) => n + b.travellers, 0);

  const cols: Column<ReportOverview["topPartners"][number]>[] = [
    { key: "a", header: "Agency", render: (t) => <div><span className="font-medium">{t.legalName}</span><p className="text-xs text-neutral-500">{t.partnerCode}</p></div> },
    { key: "b", header: "Bookings", render: (t) => t.bookings },
    { key: "p", header: "Pilgrims", render: (t) => t.travellers },
    { key: "n", header: "Net value", render: (t) => formatMoney(t.netPayable) },
    { key: "pd", header: "Paid", render: (t) => formatMoney(t.paid) },
    { key: "o", header: "Outstanding", render: (t) => <span className={Number(t.outstanding) > 0 ? "font-medium text-amber-700" : ""}>{formatMoney(t.outstanding)}</span> },
  ];

  return (
    <div>
      <PageHeader title="B2B overview" />
      <div className="mb-4 grid max-w-md grid-cols-2 gap-3">
        <Input label="From" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      {!o ? !error && <Centered><Spinner /></Centered> : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Collected" tone="green" value={formatMoney(o.money.collected)} note="Payments received minus refunds, in this period" />
            <StatCard label="Receivable" tone="amber" value={formatMoney(o.money.receivable)} note="Still owed on open bookings (all dates)" />
            <StatCard label="Overdue" tone={o.money.overdueBookings > 0 ? "red" : "slate"} value={formatMoney(o.money.overdue)} note={`${o.money.overdueBookings} booking${o.money.overdueBookings === 1 ? "" : "s"} past their balance date`} />
            <Link href="/b2b/ops/payment-proofs" className="block"><StatCard label="Waiting for you" tone="blue" value={String(o.money.awaitingVerification.count)} note={`${formatMoney(o.money.awaitingVerification.amount)} of payments to verify`} /></Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Agencies" value={String(o.partners.ACTIVE ?? 0)} note={`${o.partners.PENDING_KYC ?? 0} applications · ${o.partners.SUSPENDED ?? 0} suspended`} />
            <StatCard label="Bookings" value={String(live)} note={`${pax} pilgrims · ${count("PENDING_APPROVAL")} awaiting approval`} />
            <StatCard label="Awaiting advance" value={String(count("PENDING_PAYMENT"))} note="Seats reserved, advance not yet paid" />
            <StatCard label="Cancelled / expired" value={String(count("CANCELLED") + count("EXPIRED"))} />
          </div>
          <Panel title="Bookings by status" description="Bookings and pilgrims in this period">
            <BarsChart xKey="status" data={o.bookings.map((b) => ({ status: (b.status ?? "Unknown").replace(/_/g, " ").toLowerCase(), bookings: b.count, pilgrims: b.travellers }))}
              series={[{ key: "bookings", label: "Bookings", color: "#0369a1" }, { key: "pilgrims", label: "Pilgrims", color: "#e21e26" }]} />
          </Panel>
          <Panel title="Top agencies"><DataTable columns={cols} rows={o.topPartners} empty="No bookings in this period" /></Panel>
          <Card>
            <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Departure fill</h2><Link className="text-sm text-(--b2b-accent) hover:underline" href="/b2b/ops/departures">All departures &amp; manifests →</Link></div>
            {o.departureFill.length === 0 ? <p className="text-sm text-neutral-500">No upcoming departures with a seat limit.</p> : (
              <ul className="space-y-3">
                {o.departureFill.map((d) => {
                  const total = d.totalSeats ?? 0;
                  const pct = total ? Math.min(100, Math.round(((d.booked + d.held) / total) * 100)) : 0;
                  return (
                    <li key={d.id}>
                      <div className="mb-1 flex justify-between text-sm"><span>{d.packageTitle} · {formatDate(d.departureDate)}</span><span className="text-neutral-600">{d.booked} booked{d.held > 0 ? ` + ${d.held} held` : ""} / {total}</span></div>
                      <div className="h-2 rounded-full bg-neutral-100"><div className={`h-2 rounded-full ${pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-blue-500"}`} style={{ width: `${pct}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
