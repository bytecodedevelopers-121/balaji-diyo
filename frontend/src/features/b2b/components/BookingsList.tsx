"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { portal, useQuery, type Page } from "../lib/api";
import { formatDate, formatMoney } from "../lib/format";
import { BookingStatusBadge } from "./badges";
import { DataTable, Input, PageHeader, Pager, Select, type Column } from "./ui";
import type { AnyB2BBooking, BookingStatus } from "../types";

const STATUSES: BookingStatus[] = ["PENDING_APPROVAL", "CONFIRMED", "AMENDMENT_REQUESTED", "CANCELLED"];
const pretty = (s: string) => s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
export const bookingRef = (b: AnyB2BBooking) => (b.kind === "BOOKING" ? b.reference : `CUSTOM-${b.id.slice(-6).toUpperCase()}`);

export function BookingsList() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState<"BOOKING" | "CUSTOM">("BOOKING");
  const [status, setStatus] = useState<BookingStatus | "">("");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [text]);
  const { data, loading } = useQuery<Page<AnyB2BBooking>>(`bookings:${page}:${kind}:${status}:${q}`, () => portal.get("bookings", { page, perPage: 15, kind, status, q }));

  const columns: Column<AnyB2BBooking>[] = [
    { key: "ref", header: "Reference", render: (b) => <span className="font-mono font-medium text-neutral-900">{bookingRef(b)}</span> },
    { key: "pkg", header: "Package", render: (b) => <div><p className="text-neutral-900">{b.package?.title ?? "—"}</p>{b.kind === "BOOKING" && <p className="text-xs text-neutral-500">{b.fullName}</p>}</div> },
    { key: "date", header: "Travel", render: (b) => formatDate(b.startDate) },
    { key: "pax", header: "Pax", render: (b) => b.numberOfTraveller },
    { key: "net", header: "Net payable", render: (b) => (b.netPayable ? formatMoney(b.netPayable) : "—") },
    { key: "status", header: "Status", render: (b) => <BookingStatusBadge status={b.b2bStatus} /> },
    { key: "created", header: "Created", render: (b) => <span className="text-neutral-600">{formatDate(b.createdAt)}</span> },
  ];

  return (
    <div>
      <PageHeader title="Bookings" />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_190px_200px]">
        <Input aria-label="Search" placeholder="Search BA number, name, email…" value={text} onChange={(e) => setText(e.target.value)} />
        <Select aria-label="Type" value={kind} options={[{ value: "BOOKING", label: "Departure bookings" }, { value: "CUSTOM", label: "Custom requests" }]} onChange={(e) => { setKind(e.target.value as "BOOKING" | "CUSTOM"); setPage(1); }} />
        <Select aria-label="Status" value={status} placeholder="All statuses" options={STATUSES.map((s) => ({ value: s, label: pretty(s) }))} onChange={(e) => { setStatus(e.target.value as BookingStatus | ""); setPage(1); }} />
      </div>
      <DataTable columns={columns} rows={data?.items ?? []} loading={loading} empty="No bookings yet" onRowClick={(b) => router.push(`/b2b/bookings/${b.id}`)} />
      {data && <Pager page={data.meta.currentPage} totalPages={data.meta.totalPages} onChange={setPage} />}
    </div>
  );
}
