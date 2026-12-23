"use client";

import { htmlToText } from "@/lib/html";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";
import { portal, useQuery, type Page } from "../lib/api";
import { conversionNote, formatDate, formatLabelledMoney, formatMoney, isPriceMissing, priceSourceLabel, sortPrices } from "../lib/format";
import { Alert, DataTable, PageHeader, Pager, SearchInput, TableToolbar, type Column } from "./ui";
import { useCanBook } from "./session";
import type { CatalogPackageRow } from "../types";

/** The price this agency books at (in its settlement currency), plus the same price in the other currencies for reference. */
function YourPrice({ p }: { p: CatalogPackageRow }) {
  const others = sortPrices(p.agentPrices ?? []).filter((a) => a.currency !== p.settlementCurrency);
  return (
    <div className="min-w-40">
      {isPriceMissing(p.rate) ? (
        <>
          <p className="font-medium text-neutral-500">Price on request</p>
          <p className="text-xs text-neutral-500">No price set for you yet</p>
        </>
      ) : (
        <>
          <p className="whitespace-nowrap font-medium tabular-nums text-neutral-900">{formatMoney(p.rate.unitPrice, p.rate.currency)} <span className="text-xs font-normal text-neutral-500">/ person</span></p>
          <p className="text-xs text-neutral-500">
            {priceSourceLabel(p.rate)}
            {conversionNote(p.rate) ? <span> · {conversionNote(p.rate)}</span> : null}
          </p>
        </>
      )}
      {others.length > 0 && (
        <p className="mt-0.5 whitespace-nowrap text-[11px] tabular-nums text-neutral-400" title="The same price in other currencies at today's rate, for reference. You book and pay in your account currency.">
          {others.map((a) => formatLabelledMoney(a.price, a.currency)).join(" · ")}
        </p>
      )}
    </div>
  );
}

function Seats({ p }: { p: CatalogPackageRow }) {
  if (!p.nextDeparture) return <span className="text-neutral-400">—</span>;
  const n = p.nextDeparture.availability.available;
  // Capacity not tracked for this departure: seats are not limited, so say so rather than show a blank.
  if (n === null) return <span className="whitespace-nowrap text-neutral-600" title="No seat limit is set for the next departure">No limit</span>;
  return <span className={n === 0 ? "font-medium text-red-600" : n <= 5 ? "font-medium text-amber-700" : ""}>{n}</span>;
}

const bookBtn = "inline-flex items-center whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium";

/** Opens the package's booking section (departure, travellers, quote); packages with no departure go to a custom booking. */
function BookAction({ p }: { p: CatalogPackageRow }) {
  // The row itself is clickable: keep the button's click from also opening the row.
  const stop = (e: MouseEvent) => e.stopPropagation();
  return p.upcomingDepartures > 0 ? (
    <Link href={`/b2b/packages/${p.id}#book`} onClick={stop} className={`${bookBtn} bg-(--b2b-accent) text-white hover:bg-(--b2b-accent-strong)`}>Book now</Link>
  ) : (
    <Link href={`/b2b/custom-booking?packageId=${p.id}`} onClick={stop} className={`${bookBtn} border border-neutral-300 text-neutral-800 hover:bg-neutral-50`}>Custom booking</Link>
  );
}

export function PackagesList() {
  const router = useRouter();
  const canBook = useCanBook();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [text]);
  const { data, error, loading } = useQuery<Page<CatalogPackageRow>>(`packages:${page}:${perPage}:${q}`, () => portal.get("packages", { page, perPage, q }));

  const columns: Column<CatalogPackageRow>[] = [
    { key: "title", header: "Package", render: (p) => <div className="min-w-48"><p className="font-medium text-neutral-900">{p.title}</p>{htmlToText(p.abstract) && <p className="line-clamp-1 max-w-sm text-xs text-neutral-500">{htmlToText(p.abstract)}</p>}</div> },
    { key: "duration", header: "Duration", render: (p) => <span className="whitespace-nowrap">{Number(p.duration)} {p.durationType}{p.groupSize ? <span className="text-xs text-neutral-500"> · group {p.groupSize}</span> : null}</span> },
    { key: "price", header: "Your price / person", render: (p) => <YourPrice p={p} /> },
    { key: "next", header: "Next departure", render: (p) => (p.nextDeparture ? <span className="whitespace-nowrap">{formatDate(p.nextDeparture.departureDate)}</span> : <span className="text-neutral-400">None scheduled</span>) },
    { key: "upcoming", header: "Upcoming", render: (p) => p.upcomingDepartures },
    { key: "seats", header: "Seats left", render: (p) => <Seats p={p} /> },
    ...(canBook ? [{ key: "book", header: "", render: (p: CatalogPackageRow) => <BookAction p={p} /> }] : []),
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
