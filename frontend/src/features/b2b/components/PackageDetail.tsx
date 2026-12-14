"use client";

import { useParams } from "next/navigation";
import { portal, useQuery } from "../lib/api";
import { formatDate, formatLabelledMoney, formatMoney, sortPrices } from "../lib/format";
import { Alert, Badge, Card, Centered, PageHeader, Spinner } from "./ui";
import Link from "next/link";
import { useCanBook } from "./session";
import { QuoteHoldPanel } from "./QuoteHoldPanel";
import type { CatalogPackageDetail } from "../types";

export function PackageDetail() {
  const { id } = useParams<{ id: string }>();
  const canBook = useCanBook();
  const { data: p, error, loading } = useQuery<CatalogPackageDetail>(`catalog-detail:${id}`, () => portal.get(`packages/${id}`));
  if (loading) return <Centered><Spinner /></Centered>;
  if (error || !p) return <Alert variant="error">{error ?? "Package not found"}</Alert>;

  return (
    <div className="space-y-6">
      <PageHeader title={p.title} back={{ href: "/b2b/packages", label: "Packages" }} crumbs={[{ label: "Packages", href: "/b2b/packages" }, { label: p.title }]} />
      {p.abstract && <p className="max-w-3xl text-sm text-neutral-700">{p.abstract}</p>}

      {p.agentPrices?.length > 0 && (
        <Card>
          <h2 className="mb-2 font-semibold text-neutral-900">Your package price</h2>
          <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums">
            {sortPrices(p.agentPrices).map((a) => <li key={a.currency}><span className="font-medium">{formatLabelledMoney(a.price, a.currency)}</span> <span className="text-xs text-neutral-500">/ person</span></li>)}
          </ul>
        </Card>
      )}

      {p.contracts.length > 0 && (
        <Card>
          <h2 className="mb-2 font-semibold text-neutral-900">Your contract</h2>
          {p.contracts.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-neutral-700">
              <Badge label={c.rateType === "NET" ? "Net rate" : "Commissionable"} color="purple" />
              {c.rateType === "NET" && c.netUnitPrice && <span>Net {formatMoney(c.netUnitPrice)} / person</span>}
              {c.rateType === "COMMISSIONABLE" && <span>{Number(c.commissionPct ?? 0)}% commission</span>}
              <span>Valid {formatDate(c.validFrom)} – {formatDate(c.validTo)}</span>
              {(c.minPax || c.maxPax) && <span>{c.minPax ?? 1}–{c.maxPax ?? "∞"} travellers</span>}
              <span>Cut-off {c.cutoffHours}h before departure</span>
              {c.blackoutDates.length > 0 && <span className="text-red-600">Blackout: {c.blackoutDates.map((b) => `${b.start} → ${b.end}`).join(", ")}</span>}
            </div>
          ))}
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-semibold text-neutral-900">Departures</h2>
        {p.departures.length === 0 ? <p className="text-sm text-neutral-500">No upcoming departures.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead><tr className="text-xs uppercase tracking-wide text-neutral-500"><th className="py-2">Date</th><th>Status</th><th>Rate / person</th><th>Seats</th><th>Cut-off</th></tr></thead>
              <tbody className="divide-y divide-neutral-100">
                {p.departures.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2 font-medium text-neutral-900">{formatDate(d.departureDate)}</td>
                    <td><Badge label={d.bookable ? "Bookable" : "Unavailable"} color={d.bookable ? "green" : "gray"} /></td>
                    <td>{formatMoney(d.rate.unitPrice, d.rate.currency)} <span className="text-xs text-neutral-500">{d.rate.rateType === "NET" ? "net" : `list · ${Number(d.rate.commissionPct ?? 0)}% comm.`}</span></td>
                    <td>{d.availability.available === null ? "—" : d.availability.available}{d.availability.source === "ALLOTMENT" && <span className="ml-1 text-xs text-purple-700">(your allotment)</span>}</td>
                    <td className="text-neutral-600">{d.cutoffAt ? formatDate(d.cutoffAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {canBook && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-semibold text-neutral-900">Custom itinerary</h2><p className="text-sm text-neutral-600">Need your own dates? Submit a custom booking and enter each client&apos;s details.</p></div>
            <Link href={`/b2b/custom-booking?packageId=${p.id}`} className="inline-flex items-center rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50">Start custom booking</Link>
          </div>
        </Card>
      )}

      {p.departures.length > 0 && <QuoteHoldPanel packageId={p.id} departures={p.departures} />}
    </div>
  );
}
