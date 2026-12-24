import { useState } from "react";
import { Link } from "react-router-dom";
import { ReceiptText } from "lucide-react";
import { SearchInput } from "@/components/table/SearchInput";
import { AdminButton, AdminCard } from "@/components/b2b/admin-kit";
import { SEARCH_CLASS } from "@/components/b2b/admin-kit-styles";
import { AdminTable, type DataColumn } from "@/components/b2b/data-table";
import { ProofReview } from "@/components/b2b/ProofReview";
import { AgencyCell, ProofStatusPill, linkClass } from "@/components/b2b/ops-ui";
import { FilterSelect } from "@/components/b2b/wallet-console";
import { PROOF_STATUS_LABEL, formatDateTime, formatMoney, oneOf } from "@/components/b2b/b2b-helpers";
import { methodLabel } from "@/components/b2b/booking-money";
import { usePaymentProofs } from "@/hooks/queries/useB2BOps";
import { usePermission } from "@/hooks/usePermission";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { PATHS } from "@/constants/PATHS";
import type { PaymentProof, ProofStatus } from "@/types/b2b";

const STATUSES: ProofStatus[] = ["PENDING", "APPROVED", "REJECTED"];

/** Transfer receipts sent by agencies: all of them, or one agency's. */
export function PaymentProofsPanel({ partnerId }: { partnerId?: string }) {
  const url = useUrlFilters();
  const canVerify = usePermission("update:b2b_finance");
  const canSeeBooking = usePermission("read:b2b_booking");
  const [reviewing, setReviewing] = useState<string | null>(null);

  // The all-agency page is a work queue, so it opens on receipts to verify; an agency's page opens on its full history.
  const initial: ProofStatus | undefined = partnerId ? undefined : "PENDING";
  const status = url.get("status") === "all" ? undefined : oneOf(url.get("status"), STATUSES) ?? initial;
  const q = url.get("q");
  const filtered = !!q || status !== initial;
  const { data, isLoading, isFetching, error, refetch } = usePaymentProofs({ page: url.page, perPage: 20, status, q: q || undefined, partnerId });

  const columns: DataColumn<PaymentProof>[] = [
    ...(partnerId ? [] : [{ key: "agency", label: "Agency", className: "min-w-[240px]", render: (p: PaymentProof) => <AgencyCell partner={p.partner} tab="payments" /> }]),
    { key: "ref", label: "Reference", render: (p) => <><p className="font-mono text-[13px] text-slate-900">{p.referenceNo}</p><p className="mt-0.5 text-xs text-slate-500">{methodLabel(p.method)}</p></> },
    { key: "for", label: "Pays for", render: (p) => p.bookingId && p.bookingRef ? (canSeeBooking ? <Link to={PATHS.B2B_BOOKING_DETAIL(p.bookingId)} className={linkClass}>{p.bookingRef}</Link> : p.bookingRef) : <span className="text-slate-600">Wallet top-up</span> },
    { key: "sent", label: "Submitted", render: (p) => <span className="whitespace-nowrap tabular-nums text-slate-700">{formatDateTime(p.createdAt)}</span> },
    { key: "amount", label: "Amount", align: "right", render: (p) => (
      <>
        <p className="font-medium tabular-nums text-slate-900">{formatMoney(p.amount, p.currency)}</p>
        {p.receivedAmount && Number(p.receivedAmount) !== Number(p.amount) && <p className="mt-0.5 text-xs tabular-nums text-amber-700">{formatMoney(p.receivedAmount, p.currency)} verified</p>}
      </>
    ) },
    { key: "status", label: "Status", render: (p) => <ProofStatusPill status={p.status} /> },
    { key: "open", label: "", align: "right", render: (p) => p.status === "PENDING" && canVerify
      ? <AdminButton size="sm" onClick={() => setReviewing(p.id)} aria-label={`Review ${p.referenceNo}`}>Review</AdminButton>
      : <AdminButton size="sm" variant="secondary" onClick={() => setReviewing(p.id)} aria-label={`Open ${p.referenceNo}`}>Open</AdminButton> },
  ];

  return (
    <AdminCard className="overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterSelect label="Status" value={status ?? "all"} onChange={(e) => url.set({ status: e.target.value })}>
          <option value="all">All receipts</option>
          {STATUSES.map((s) => <option key={s} value={s}>{PROOF_STATUS_LABEL[s]}</option>)}
        </FilterSelect>
        <div className="w-full lg:w-72"><SearchInput value={q} onChange={(v) => url.set({ q: v.trim() })} placeholder={partnerId ? "Search reference…" : "Search reference or agency…"} inputClassName={SEARCH_CLASS} /></div>
      </div>
      <AdminTable
        label="Payment receipts" columns={columns} rows={data?.items ?? []} isLoading={isLoading} isFetching={isFetching} error={error} onRetry={() => void refetch()}
        empty={status === "PENDING"
          ? { icon: <ReceiptText className="h-5 w-5" />, title: "Nothing to verify", body: "New transfer receipts from agencies appear here." }
          : { icon: <ReceiptText className="h-5 w-5" />, title: "No receipts yet", body: "Receipts for bank and wallet transfers appear here once the agency submits them." }}
        onClearFilters={filtered ? () => url.set({ status: null, q: null }) : undefined}
        onRowClick={(p) => setReviewing(p.id)} meta={data?.meta} noun={["receipt", "receipts"]} onPageChange={(page) => url.set({ page })}
      />
      {reviewing && <ProofReview id={reviewing} onClose={() => setReviewing(null)} />}
    </AdminCard>
  );
}
