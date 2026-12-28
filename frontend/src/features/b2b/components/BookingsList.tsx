"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { portal, useQuery, type Page } from "../lib/api";
import { formatDate, formatMoney, bookingCurrency } from "../lib/format";
import { BookingStatusBadge, PaymentStatusBadge } from "./badges";
import { Eye, Pencil, XCircle } from "lucide-react";
import { Alert, DataTable, PageHeader, RowActions, SearchInput, Pager, Select, TableToolbar, type Column } from "./ui";
import { CancelBookingDialog } from "./CancelBookingDialog";
import { useCan } from "./session";
import { isOpenBooking } from "../lib/booking-rules";
import type { AnyB2BBooking, BookingStatus } from "../types";

const STATUSES: BookingStatus[] = ["PENDING_APPROVAL", "CHANGES_REQUESTED", "CONFIRMED", "AMENDMENT_REQUESTED", "COMPLETED", "CANCELLED"];
const pretty = (s: string) => s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
export const bookingRef = (b: AnyB2BBooking) => (b.kind === "BOOKING" ? b.reference : `CUSTOM-${b.id.slice(-6).toUpperCase()}`);

export function BookingsList() {
  const router = useRouter();
  const canUpdate = useCan("update:portal_booking");
  const [cancelling, setCancelling] = useState<AnyB2BBooking | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [kind, setKind] = useState<"BOOKING" | "CUSTOM">("BOOKING");
  const [status, setStatus] = useState<BookingStatus | "">("");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [text]);
  const { data, error, loading, reload } = useQuery<Page<AnyB2BBooking>>(`bookings:${page}:${perPage}:${kind}:${status}:${q}`, () => portal.get("bookings", { page, perPage, kind, status, q }));

  const columns: Column<AnyB2BBooking>[] = [
    { key: "ref", header: "Reference", render: (b) => <span className="font-mono font-medium text-neutral-900">{bookingRef(b)}</span> },
    { key: "pkg", header: "Package", render: (b) => <div><p className="text-neutral-900">{b.package?.title ?? "—"}</p>{b.kind === "BOOKING" && <p className="text-xs text-neutral-500">{b.fullName}</p>}</div> },
    { key: "date", header: "Travel", render: (b) => formatDate(b.startDate) },
    { key: "pax", header: "Pax", render: (b) => b.numberOfTraveller },
    { key: "net", header: "Total", render: (b) => (b.netPayable ? formatMoney(b.netPayable, bookingCurrency(b)) : "—") },
    { key: "paid", header: "Paid", render: (b) => (b.kind === "BOOKING" ? formatMoney(b.amountPaid, bookingCurrency(b)) : "—") },
    { key: "due", header: "Due", render: (b) => (b.kind === "BOOKING" && Number(b.outstanding) > 0 ? formatMoney(b.outstanding, bookingCurrency(b)) : "—") },
    { key: "pay", header: "Payment", render: (b) => (b.kind === "BOOKING" ? <PaymentStatusBadge status={b.paymentStatus} /> : "—") },
    { key: "status", header: "Status", render: (b) => <BookingStatusBadge status={b.b2bStatus} /> },
    { key: "created", header: "Created", render: (b) => <span className="text-neutral-600">{formatDate(b.createdAt)}</span> },
    { key: "actions", header: "", render: (b) => {
      const open = isOpenBooking(b.b2bStatus);
      const canCancel = b.kind === "CUSTOM" ? b.b2bStatus === "PENDING_APPROVAL" : open;
      return (
        <RowActions actions={[
          { label: "View", icon: Eye, href: `/b2b/bookings/${b.id}` },
          { label: "Edit", icon: Pencil, href: `/b2b/bookings/${b.id}/edit`, hidden: !canUpdate || b.kind === "CUSTOM", disabled: !open, reason: "This booking is closed" },
          { label: b.kind === "CUSTOM" ? "Withdraw" : "Cancel", icon: XCircle, tone: "danger", hidden: !canUpdate, disabled: !canCancel, reason: "This booking can no longer be cancelled", onClick: () => setCancelling(b) },
        ]} />
      );
    } },
  ];

  return (
    <div>
      <PageHeader title="Bookings" />
      {error && <div className="mb-4"><Alert variant="error">{error}</Alert></div>}
      <TableToolbar
        search={<SearchInput className="w-full sm:w-72" placeholder="Search BA number, name, email…" value={text} onChange={setText} />}
        filters={<>
        <Select className="w-48" aria-label="Type" value={kind} options={[{ value: "BOOKING", label: "Departure bookings" }, { value: "CUSTOM", label: "Custom requests" }]} onChange={(e) => { setKind(e.target.value as "BOOKING" | "CUSTOM"); setPage(1); }} />
        <Select className="w-48" aria-label="Status" value={status} placeholder="All statuses" options={STATUSES.map((s) => ({ value: s, label: pretty(s) }))} onChange={(e) => { setStatus(e.target.value as BookingStatus | ""); setPage(1); }} />
        </>}
      />
      <DataTable columns={columns} rows={data?.items ?? []} loading={loading} empty="No bookings yet" onRowClick={(b) => router.push(`/b2b/bookings/${b.id}`)} />
      {cancelling && <CancelBookingDialog booking={cancelling} open onClose={() => setCancelling(null)} onDone={() => reload()} />}
      {data && <Pager page={data.meta.currentPage} totalPages={data.meta.totalPages} onChange={setPage} total={data.meta.total} perPage={perPage} onPerPageChange={(n) => { setPerPage(n); setPage(1); }} />}
    </div>
  );
}
