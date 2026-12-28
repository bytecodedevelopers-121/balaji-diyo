"use client";

import { useState } from "react";
import Link from "next/link";
import { portal, useQuery, type Page } from "../lib/api";
import { bookingCurrency, formatDate, formatMoney } from "../lib/format";
import { Alert, Btn, DataTable, PageHeader, Pager, type Column } from "./ui";
import { useCan } from "./session";
import { ProofHistory, SubmitProofModal } from "./PaymentProofs";
import { DueStats } from "./DueStats";
import { PaymentStatusBadge } from "./badges";
import type { B2BBooking } from "../types";

/** What the agency owes, booking by booking, and the transfer receipts it has submitted. */
export function PaymentsView() {
  const canFinance = useCan("read:portal_finance");
  const canPay = useCan("create:portal_finance");
  const [refreshKey, setRefreshKey] = useState(0);
  const [page, setPage] = useState(1);
  const dues = useQuery<Page<B2BBooking>>(`due-bookings:${page}:${refreshKey}`, () => portal.get("bookings", { page, perPage: 10, kind: "BOOKING", due: "true" }));
  const [paying, setPaying] = useState<B2BBooking | null>(null);

  const columns: Column<B2BBooking>[] = [
    { key: "ref", header: "Booking", render: (b) => <Link href={`/b2b/bookings/${b.id}`} className="font-mono text-sm font-medium text-(--b2b-accent) hover:underline">{b.reference}</Link> },
    { key: "pkg", header: "Package", render: (b) => <span className="text-neutral-700">{b.package?.title ?? "—"}</span> },
    { key: "dep", header: "Departure", render: (b) => <span className="whitespace-nowrap text-neutral-600">{formatDate(b.startDate)}</span> },
    { key: "net", header: "Total", render: (b) => formatMoney(b.netPayable ?? 0, bookingCurrency(b)) },
    { key: "paid", header: "Paid", render: (b) => formatMoney(b.amountPaid, bookingCurrency(b)) },
    { key: "due", header: "Due", render: (b) => <span className="font-semibold text-neutral-900">{formatMoney(b.outstanding, bookingCurrency(b))}</span> },
    { key: "status", header: "Payment", render: (b) => <PaymentStatusBadge status={b.paymentStatus} /> },
    ...(canPay ? [{ key: "pay", header: "", render: (b: B2BBooking) => <Btn size="sm" variant="outline" onClick={() => setPaying(b)}>Pay</Btn> }] : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Payments" subtitle="Pay each booking by bank transfer, in full or in installments, and upload the receipt. The amount due goes down once our finance team verifies it." />
      <DueStats refreshKey={refreshKey} />
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-neutral-900">Bookings to pay</h2>
        {dues.error && <Alert variant="error">{dues.error}</Alert>}
        <DataTable columns={columns} rows={dues.data?.items ?? []} loading={dues.loading} empty="Nothing due" />
        {dues.data && <Pager page={dues.data.meta.currentPage} totalPages={dues.data.meta.totalPages} onChange={setPage} />}
      </div>
      {canFinance && <ProofHistory refreshKey={refreshKey} />}
      {paying && (
        <SubmitProofModal
          open
          onClose={() => setPaying(null)}
          onDone={() => setRefreshKey((k) => k + 1)}
          booking={{ id: paying.id, reference: paying.reference, outstanding: paying.outstanding, currency: paying.currency }}
        />
      )}
    </div>
  );
}
