"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { portal, useQuery, type Page } from "../lib/api";
import { formatDate, formatMoney } from "../lib/format";
import { Alert, Badge, Card, Centered, Input, PageHeader, Pager, Spinner } from "./ui";
import type { CatalogPackageRow, RateSummary } from "../types";

function RateLine({ rate }: { rate: RateSummary }) {
  const net = rate.rateType === "NET";
  return (
    <div className="text-sm">
      <p className="text-neutral-900"><span className="text-xs uppercase tracking-wide text-neutral-500">{net ? "Net from" : "List from"}</span> <span className="text-lg font-semibold">{formatMoney(rate.unitPrice, rate.currency)}</span><span className="text-neutral-500"> / person</span></p>
      {!net && rate.commissionPct && <p className="text-xs text-green-700">Earn {Number(rate.commissionPct)}% commission</p>}
    </div>
  );
}

export function CatalogList() {
  const [page, setPage] = useState(1);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [text]);
  const { data, error, loading } = useQuery<Page<CatalogPackageRow>>(`catalog:${page}:${q}`, () => portal.get("packages", { page, perPage: 12, q }));

  return (
    <div>
      <PageHeader title="Package catalog" />
      <div className="mb-4 max-w-md"><Input aria-label="Search packages" placeholder="Search packages…" value={text} onChange={(e) => setText(e.target.value)} /></div>
      {error && <Alert variant="error">{error}</Alert>}
      {loading ? <Centered><Spinner /></Centered> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(data?.items ?? []).map((p) => (
            <Link key={p.id} href={`/b2b/catalog/${p.id}`} className="block">
              <Card className="h-full transition-shadow hover:shadow-lg">
                <div className="mb-2 flex items-start justify-between gap-2"><h2 className="font-semibold text-neutral-900">{p.title}</h2>{p.hasContract && <Badge label="Contract rate" color="purple" />}</div>
                <p className="mb-3 text-xs text-neutral-500">{Number(p.duration)} {p.durationType}{p.groupSize ? ` · group ${p.groupSize}` : ""}</p>
                <RateLine rate={p.rate} />
                <p className="mt-3 border-t border-neutral-100 pt-3 text-xs text-neutral-600">
                  {p.nextDeparture ? `Next ${formatDate(p.nextDeparture.departureDate)} · ${p.upcomingDepartures} upcoming${p.nextDeparture.availability.available !== null ? ` · ${p.nextDeparture.availability.available} seats` : ""}` : "No upcoming departures"}
                </p>
              </Card>
            </Link>
          ))}
          {data && data.items.length === 0 && <p className="text-sm text-neutral-500">No packages found.</p>}
        </div>
      )}
      {data && <Pager page={data.meta.currentPage} totalPages={data.meta.totalPages} onChange={setPage} />}
    </div>
  );
}
