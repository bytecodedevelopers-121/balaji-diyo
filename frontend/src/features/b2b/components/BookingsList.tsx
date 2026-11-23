"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { portal, useQuery, type Page } from "../lib/api";
import { formatDate, formatMoney } from "../lib/format";
import { BookingStatusBadge, PaymentStatusBadge } from "./badges";
import { DataTable, PageHeader, SearchInput, Pager, Select, type Column } from "./ui";
import type { AnyB2BBooking, BookingStatus } from "../types";

const STATUSES: BookingStatus[] = ["PENDING_APPROVAL", "CHANGES_REQUESTED", "PENDING_PAYMENT", "CONFIRMED", "AMENDMENT_REQUESTED", "COMPLETED", "CANCELLED", "EXPIRED"];
const pretty = (s: string) => s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
export const bookingRef = (b: AnyB2BBooking) => (b.kind === "BOOKING" ? b.reference : `CUSTOM-${b.id.slice(-6).toUpperCase()}`);

export function BookingsList() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [kind, setKind] = useState<"BOOKING" | "CUSTOM">("BOOKING");
  const [status, setStatus] = useState<BookingStatus | "">("");
  const [overdue, setOverdue] = useState(false);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [text]);
  const { data, loading } = useQuery<Page<AnyB2BBooking>>(`bookings:${page}:${perPage}:${kind}:${status}:${overdue}:${q}`, () => portal.get("bookings", { page, perPage, kind, status, q, overdue: overdue || undefined }));

  const columns: Column<AnyB2BBooking>[] = [
    { key: "ref", header: "Reference", render: (b) => <span className="font-mono font-medium text-neutral-900">{bookingRef(b)}</span> },
    { key: "pkg", header: "Package", render: (b) => <div><p className="text-neutral-900">{b.package?.title ?? "—"}</p>{b.kind === "BOOKING" && <p className="text-xs text-neutral-500">{b.fullName}</p>}</div> },
    { key: "date", header: "Travel", render: (b) => formatDate(b.startDate) },
    { key: "pax", header: "Pax", render: (b) => b.numberOfTraveller },
    { key: "net", header: "Total", render: (b) => (b.netPayable ? formatMoney(b.netPayable) : "—") },
    { key: "paid", header: "Paid", render: (b) => (b.kind === "BOOKING" ? formatMoney(b.amountPaid) : "—") },
    { key: "due", header: "Due", render: (b) => (b.kind === "BOOKING" && Number(b.outstanding) > 0 ? <span className={b.overdue ? "font-medium text-red-600" : ""}>{formatMoney(b.outstanding)}</span> : "—") },
    { key: "pay", header: "Payment", render: (b) => (b.kind === "BOOKING" ? <PaymentStatusBadge status={b.paymentStatus} overdue={b.overdue} /> : "—") },
    { key: "status", header: "Status", render: (b) => <BookingStatusBadge status={b.b2bStatus} /> },
    { key: "created", header: "Created", render: (b) => <span className="text-neutral-600">{formatDate(b.createdAt)}</span> },
  ];

  return (
    <div>
      <PageHeader title="Bookings" />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_190px_200px_auto]">
        <SearchInput placeholder="Search BA number, name, email…" value={text} onChange={setText} />
        <Select aria-label="Type" value={kind} options={[{ value: "BOOKING", label: "Departure bookings" }, { value: "CUSTOM", label: "Custom requests" }]} onChange={(e) => { setKind(e.target.value as "BOOKING" | "CUSTOM"); setPage(1); }} />
        <Select aria-label="Status" value={status} placeholder="All statuses" options={STATUSES.map((s) => ({ value: s, label: pretty(s) }))} onChange={(e) => { setStatus(e.target.value as BookingStatus | ""); setPage(1); }} />
        <label className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" checked={overdue} onChange={(e) => { setOverdue(e.target.checked); setPage(1); }} />Overdue only</label>
      </div>
      <DataTable columns={columns} rows={data?.items ?? []} loading={loading} empty="No bookings yet" onRowClick={(b) => router.push(`/b2b/bookings/${b.id}`)} />
      {data && <Pager page={data.meta.currentPage} totalPages={data.meta.totalPages} onChange={setPage} total={data.meta.total} perPage={perPage} onPerPageChange={(n) => { setPerPage(n); setPage(1); }} />}
    </div>
  );
}
