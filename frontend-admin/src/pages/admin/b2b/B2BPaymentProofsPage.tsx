import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { PageModal as Modal } from "@/components/ui/PageModal";
import { SearchInput } from "@/components/table/SearchInput";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { Pagination } from "@/components/table/Pagination";
import { formatMoney } from "@/components/b2b/b2b-helpers";
import { openKycFile } from "@/services/b2b.service";
import { useAdminPaymentProofs, useApprovePaymentProof, useRejectPaymentProof } from "@/hooks/queries/useB2B";
import { usePermission } from "@/hooks/usePermission";
import { getDetailedErrorMessage } from "@/lib/apiError";
import { formatDate } from "@/lib/formatDate";
import type { PaymentProof, ProofStatus } from "@/types/b2b";

const STATUS: Record<ProofStatus, { label: string; variant: BadgeVariant }> = {
  PENDING: { label: "Awaiting verification", variant: "orange" },
  APPROVED: { label: "Verified", variant: "green" },
  REJECTED: { label: "Rejected", variant: "red" },
};
const METHOD: Record<string, string> = { BANK_TRANSFER: "Bank transfer", UPI: "UPI", IME_REMITTANCE: "IME / IndoNepal", ESEWA: "eSewa", KHALTI: "Khalti", FONEPAY: "Fonepay", OTHER: "Other" };
const agency = (p: PaymentProof) => p.partner?.tradeName ?? p.partner?.legalName ?? "—";

function ReviewDialog({ proof, onClose }: { proof: PaymentProof; onClose: () => void }) {
  const canEdit = usePermission("update:b2b_finance");
  const approve = useApprovePaymentProof();
  const reject = useRejectPaymentProof();
  const [received, setReceived] = useState(proof.amount);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = proof.status === "PENDING";
  const busy = approve.isPending || reject.isPending;

  const doApprove = () => {
    setError(null);
    const n = Number(received);
    if (!(n > 0)) return setError("Enter the amount you actually received.");
    if (n > Number(proof.amount)) return setError("Received cannot be more than the agent submitted. Use a ledger adjustment for extra money.");
    approve.mutate({ id: proof.id, ...(n !== Number(proof.amount) ? { receivedAmount: n } : {}), ...(note.trim() ? { note: note.trim() } : {}) }, { onSuccess: onClose, onError: (e) => setError(getDetailedErrorMessage(e)) });
  };
  const doReject = () => {
    setError(null);
    if (reason.trim().length < 3) return setError("Give the agent a reason.");
    reject.mutate({ id: proof.id, reason: reason.trim() }, { onSuccess: onClose, onError: (e) => setError(getDetailedErrorMessage(e)) });
  };
  const fail = (e: unknown) => setError(getDetailedErrorMessage(e));

  return (
    <Modal isOpen onClose={onClose} title={`Payment · ${agency(proof)}`} size="md"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Close</Button>
          {pending && canEdit && !rejecting && <Button variant="danger" onClick={() => setRejecting(true)} disabled={busy}>Reject…</Button>}
          {pending && canEdit && !rejecting && <Button onClick={doApprove} isLoading={approve.isPending}>{proof.bookingRef ? "Approve & apply to booking" : "Approve & credit wallet"}</Button>}
          {pending && canEdit && rejecting && <Button variant="secondary" onClick={() => setRejecting(false)} disabled={busy}>Back</Button>}
          {pending && canEdit && rejecting && <Button variant="danger" onClick={doReject} isLoading={reject.isPending}>Confirm rejection</Button>}
        </div>
      }>
      <div className="space-y-3 text-sm">
        {error && <Alert variant="error" message={error} />}
        <dl className="grid grid-cols-[9rem_1fr] gap-y-1.5">
          <dt className="text-gray-500">Agency</dt><dd>{agency(proof)} <span className="text-gray-400">({proof.partner?.partnerCode})</span></dd>
          <dt className="text-gray-500">Applies to</dt><dd>{proof.bookingRef ? `Booking ${proof.bookingRef} (no wallet credit)` : "Wallet top-up"}</dd>
          <dt className="text-gray-500">Method</dt><dd>{METHOD[proof.method] ?? proof.method}</dd>
          <dt className="text-gray-500">Reference</dt><dd className="font-mono">{proof.referenceNo}</dd>
          <dt className="text-gray-500">Amount submitted</dt><dd className="font-semibold">{formatMoney(proof.amount, proof.currency)}</dd>
          <dt className="text-gray-500">Transfer date</dt><dd>{proof.transferredAt ? formatDate(proof.transferredAt) : "—"}</dd>
          <dt className="text-gray-500">Submitted</dt><dd>{formatDate(proof.createdAt)}</dd>
          <dt className="text-gray-500">Status</dt><dd><Badge label={STATUS[proof.status].label} variant={STATUS[proof.status].variant} /></dd>
          {proof.receivedAmount && <><dt className="text-gray-500">Verified amount</dt><dd className="font-semibold">{formatMoney(proof.receivedAmount, proof.currency)}</dd></>}
          {proof.note && <><dt className="text-gray-500">Agent note</dt><dd>{proof.note}</dd></>}
          {proof.reviewNote && <><dt className="text-gray-500">Review note</dt><dd>{proof.reviewNote}</dd></>}
        </dl>
        <Button variant="outline" size="sm" onClick={() => openKycFile(`/admin/b2b/payment-proofs/${proof.id}/receipt`).catch(fail)}>View receipt ({proof.fileName})</Button>
        {pending && canEdit && !rejecting && (
          <div className="space-y-3 border-t border-gray-100 pt-3">
            <Input label={`Amount actually received (${proof.currency})`} type="number" min={0} step="0.01" value={received} onChange={(e) => setReceived(e.target.value)} hint="Check it against your bank or remittance statement. Enter less than submitted if only part arrived." />
            <Input label="Note to agent (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        )}
        {pending && canEdit && rejecting && <Textarea label="Reason (shown to the agent)" value={reason} onChange={(e) => setReason(e.target.value)} />}
      </div>
    </Modal>
  );
}

export default function B2BPaymentProofsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<ProofStatus | "">("PENDING");
  const [q, setQ] = useState("");
  const { data, isLoading } = useAdminPaymentProofs({ page, perPage: 15, status: status || undefined, q: q || undefined });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = data?.data.items ?? [];
  const selected = rows.find((r) => r.id === selectedId) ?? null;
  const meta = data?.data.meta;

  const columns: DataTableColumn<PaymentProof>[] = [
    { key: "date", header: "Submitted", render: (p) => <span className="whitespace-nowrap">{formatDate(p.createdAt)}</span> },
    { key: "agency", header: "Agency", render: (p) => <div><p className="font-medium text-gray-900">{agency(p)}</p><p className="text-xs text-gray-500">{p.partner?.partnerCode}</p></div> },
    { key: "method", header: "Method", render: (p) => METHOD[p.method] ?? p.method },
    { key: "ref", header: "Reference", render: (p) => <div><span className="font-mono text-xs">{p.referenceNo}</span><p className="text-xs text-gray-500">{p.bookingRef ? `pays ${p.bookingRef}` : "wallet top-up"}</p></div> },
    { key: "amt", header: "Submitted", render: (p) => formatMoney(p.amount, p.currency) },
    { key: "recv", header: "Verified", render: (p) => (p.receivedAmount ? formatMoney(p.receivedAmount, p.currency) : "—") },
    { key: "status", header: "Status", render: (p) => <Badge label={STATUS[p.status].label} variant={STATUS[p.status].variant} /> },
    { key: "act", header: "", render: (p) => <Button size="sm" variant={p.status === "PENDING" ? "primary" : "outline"} onClick={() => setSelectedId(p.id)}>{p.status === "PENDING" ? "Review" : "Open"}</Button> },
  ];

  return (
    <div>
      <PageHeader title="Payment verification" />
      <p className="-mt-3 mb-4 text-sm text-gray-500">Receipts submitted by agencies who paid by transfer. Approving credits their wallet.</p>
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search reference or agency…" />
        <Select value={status} options={[{ value: "", label: "All statuses" }, { value: "PENDING", label: "Awaiting verification" }, { value: "APPROVED", label: "Verified" }, { value: "REJECTED", label: "Rejected" }]} onChange={(e) => { setStatus(e.target.value as ProofStatus | ""); setPage(1); }} />
      </div>
      <DataTable columns={columns} data={rows} isLoading={isLoading} emptyMessage={status === "PENDING" ? "Nothing waiting for verification" : "No payments found"} />
      {meta && meta.totalPages > 1 && <Pagination page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} limit={meta.perPage} onPageChange={setPage} />}
      {selected && <ReviewDialog key={selected.id} proof={selected} onClose={() => setSelectedId(null)} />}
    </div>
  );
}
