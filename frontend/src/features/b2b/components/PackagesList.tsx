"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { portal, useQuery, type Page } from "../lib/api";
import { formatDate, formatLabelledMoney, formatMoney, sortPrices } from "../lib/format";
import { Alert, Badge, DataTable, PageHeader, Pager, SearchInput, TableToolbar, type Column } from "./ui";
import type { CatalogPackageRow } from "../types";

function Rate({ p }: { p: CatalogPackageRow }) {
  const net = p.rate.rateType === "NET";
  return (
    <div>
      <p className="font-medium text-neutral-900">{formatMoney(p.rate.unitPrice, p.rate.currency)} <span className="text-xs font-normal text-neutral-500">/ person</span></p>
      <p className="text-xs text-neutral-500">{net ? "Net rate" : "List price"}{!net && p.rate.commissionPct ? <span className="text-green-700"> · {Number(p.rate.commissionPct)}% commission</span> : null}</p>
    </div>
  );
}

function AgentPrices({ p }: { p: CatalogPackageRow }) {
  if (!p.agentPrices?.length) return <span className="text-neutral-400">—</span>;
  return (
    <ul className="space-y-0.5 whitespace-nowrap tabular-nums">
      {sortPrices(p.agentPrices).map((a) => <li key={a.currency}>{formatLabelledMoney(a.price, a.currency)}</li>)}
    </ul>
  );
}

function Seats({ p }: { p: CatalogPackageRow }) {
  const n = p.nextDeparture?.availability.available;
  if (n === null || n === undefined) return <span className="text-neutral-400">—</span>;
  return <span className={n === 0 ? "font-medium text-red-600" : n <= 5 ? "font-medium text-amber-700" : ""}>{n}</span>;
}

export function PackagesList() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [text]);
  const { data, error, loading } = useQuery<Page<CatalogPackageRow>>(`packages:${page}:${perPage}:${q}`, () => portal.get("packages", { page, perPage, q }));

  const columns: Column<CatalogPackageRow>[] = [
    { key: "title", header: "Package", render: (p) => <div className="min-w-48"><p className="font-medium text-neutral-900">{p.title}</p>{p.abstract && <p className="line-clamp-1 max-w-sm text-xs text-neutral-500">{p.abstract}</p>}</div> },
    { key: "duration", header: "Duration", render: (p) => <span className="whitespace-nowrap">{Number(p.duration)} {p.durationType}{p.groupSize ? <span className="text-xs text-neutral-500"> · group {p.groupSize}</span> : null}</span> },
    { key: "rate", header: "Rate", render: (p) => <Rate p={p} /> },
    { key: "agentPrices", header: "Your price / person", render: (p) => <AgentPrices p={p} /> },
    { key: "next", header: "Next departure", render: (p) => (p.nextDeparture ? <span className="whitespace-nowrap">{formatDate(p.nextDeparture.departureDate)}</span> : <span className="text-neutral-400">None scheduled</span>) },
    { key: "upcoming", header: "Upcoming", render: (p) => p.upcomingDepartures },
    { key: "seats", header: "Seats left", render: (p) => <Seats p={p} /> },
    { key: "contract", header: "Contract", render: (p) => (p.hasContract ? <Badge label="Contract rate" color="purple" /> : <span className="text-neutral-400">—</span>) },
  ];

  return (
    <div>
      <PageHeader title="Packages" />
      <TableToolbar search={<SearchInput className="w-full sm:w-72" label="Search packages" placeholder="Search packages…" value={text} onChange={setText} />} />
      {error && <Alert variant="error">{error}</Alert>}
      <DataTable columns={columns} rows={data?.items ?? []} loading={loading} empty="No packages found" onRowClick={(p) => router.push(`/b2b/packages/${p.id}`)} />
      {data && <Pager page={data.meta.currentPage} totalPages={data.meta.totalPages} onChange={setPage} total={data.meta.total} perPage={perPage} onPerPageChange={(n) => { setPerPage(n); setPage(1); }} />}
    </div>
  );
}
