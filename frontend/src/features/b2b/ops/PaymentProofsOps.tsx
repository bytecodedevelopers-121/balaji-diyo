"use client";

import { useState } from "react";
import { staff, useAction, useQuery, errorMessage, type Page } from "../lib/api";
import { formatDate, formatMoney, PROOF_STATUS } from "../lib/format";
import { Alert, Badge, Btn, DataTable, Input, Modal, PageHeader, Pager, SearchInput, Select, Textarea, type Column } from "../components/ui";
import { useCan } from "../components/session";
import { PAYMENT_METHODS, type PaymentProof, type ProofStatus } from "../types";
import { Needs, qkey, usePage } from "./common";

const METHOD = Object.fromEntries(PAYMENT_METHODS.map((m) => [m.value, m.label])) as Record<string, string>;
const agency = (p: PaymentProof) => p.partner?.tradeName ?? p.partner?.legalName ?? "—";

export function PaymentProofsOps() { return <Needs perm="read:b2b_finance"><Inner /></Needs>; }

function Inner() {
  const { page, setPage, reset } = usePage();
  const [status, setStatus] = useState<ProofStatus | "">("PENDING");
  const [q, setQ] = useState("");
  const params = { page, perPage: 15, status, q };
  const list = useQuery<Page<PaymentProof>>(qkey("ops-proofs", params), () => staff.get<Page<PaymentProof>>("payment-proofs", params));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = list.data?.items ?? [];
  const selected = rows.find((r) => r.id === selectedId) ?? null;
  const meta = list.data?.meta;

  const columns: Column<PaymentProof>[] = [
    { key: "date", header: "Submitted", render: (p) => <span className="whitespace-nowrap">{formatDate(p.createdAt)}</span> },
    { key: "agency", header: "Agency", render: (p) => <div><p className="font-medium">{agency(p)}</p><p className="text-xs text-neutral-500">{p.partner?.partnerCode}</p></div> },
    { key: "method", header: "Method", render: (p) => METHOD[p.method] ?? p.method },
    { key: "ref", header: "Reference", render: (p) => <div><span className="font-mono text-xs">{p.referenceNo}</span><p className="text-xs text-neutral-500">{p.bookingRef ? `pays ${p.bookingRef}` : "wallet top-up"}</p></div> },
    { key: "amt", header: "Submitted", render: (p) => formatMoney(p.amount, p.currency) },
    { key: "recv", header: "Verified", render: (p) => p.receivedAmount ? formatMoney(p.receivedAmount, p.currency) : "—" },
    { key: "status", header: "Status", render: (p) => <Badge label={PROOF_STATUS[p.status].label} color={PROOF_STATUS[p.status].color} /> },
    { key: "act", header: "", render: (p) => <Btn size="sm" variant={p.status === "PENDING" ? "primary" : "outline"} onClick={() => setSelectedId(p.id)}>{p.status === "PENDING" ? "Review" : "Open"}</Btn> },
  ];

  return (
    <div>
      <PageHeader title="Payment verification" subtitle="Receipts submitted by agencies who paid by transfer. Approving credits their wallet." />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
        <SearchInput value={q} onChange={(v) => { setQ(v); reset(); }} placeholder="Search reference or agency…" />
        <Select aria-label="Status" value={status} options={[{ value: "", label: "All statuses" }, { value: "PENDING", label: "Awaiting verification" }, { value: "APPROVED", label: "Verified" }, { value: "REJECTED", label: "Rejected" }]} onChange={(e) => { setStatus(e.target.value as ProofStatus | ""); reset(); }} />
      </div>
      {list.error && <Alert variant="error">{list.error}</Alert>}
      <DataTable columns={columns} rows={rows} loading={list.loading} empty={status === "PENDING" ? "Nothing waiting for verification" : "No payments found"} />
      {meta && <div className="mt-3"><Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={setPage} /></div>}
      {selected && <ReviewDialog key={selected.id} proof={selected} onClose={() => setSelectedId(null)} onDone={() => { setSelectedId(null); list.reload(); }} />}
    </div>
  );
}

function ReviewDialog({ proof, onClose, onDone }: { proof: PaymentProof; onClose: () => void; onDone: () => void }) {
  const canEdit = useCan("update:b2b_finance");
  const approve = useAction((body: unknown) => staff.send("POST", `payment-proofs/${proof.id}/approve`, body).then(() => true as const));
  const reject = useAction((reason: string) => staff.send("POST", `payment-proofs/${proof.id}/reject`, { reason }).then(() => true as const));
  const [received, setReceived] = useState(proof.amount);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const pending = proof.status === "PENDING";
  const busy = approve.pending || reject.pending;

  const doApprove = async () => {
    setLocalError(null);
    const n = Number(received);
    if (!(n > 0)) return setLocalError("Enter the amount you actually received.");
    if (n > Number(proof.amount)) return setLocalError("Received cannot be more than the agent submitted. Use a ledger adjustment for extra money.");
    if (await approve.run({ ...(n !== Number(proof.amount) ? { receivedAmount: n } : {}), ...(note.trim() ? { note: note.trim() } : {}) })) onDone();
  };
  const doReject = async () => {
    setLocalError(null);
    if (reason.trim().length < 3) return setLocalError("Give the agent a reason.");
    if (await reject.run(reason.trim())) onDone();
  };
  const error = localError ?? approve.error ?? reject.error;

  return (
    <Modal open onClose={onClose} title={`Payment · ${agency(proof)}`}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Btn variant="secondary" onClick={onClose}>Close</Btn>
          {pending && canEdit && !rejecting && <Btn variant="danger" onClick={() => setRejecting(true)} disabled={busy}>Reject…</Btn>}
          {pending && canEdit && !rejecting && <Btn onClick={doApprove} loading={approve.pending}>{proof.bookingRef ? "Approve & apply to booking" : "Approve & credit wallet"}</Btn>}
          {pending && canEdit && rejecting && <Btn variant="secondary" onClick={() => setRejecting(false)} disabled={busy}>Back</Btn>}
          {pending && canEdit && rejecting && <Btn variant="danger" onClick={doReject} loading={reject.pending}>Confirm rejection</Btn>}
        </div>
      }>
      <div className="space-y-3 text-sm">
        {error && <Alert variant="error">{error}</Alert>}
        <dl className="grid grid-cols-[9rem_1fr] gap-y-1.5">
          <dt className="text-neutral-500">Agency</dt><dd>{agency(proof)} <span className="text-neutral-400">({proof.partner?.partnerCode})</span></dd>
          <dt className="text-neutral-500">Applies to</dt><dd>{proof.bookingRef ? `Booking ${proof.bookingRef} (no wallet credit)` : "Wallet top-up"}</dd>
          <dt className="text-neutral-500">Method</dt><dd>{METHOD[proof.method] ?? proof.method}</dd>
          <dt className="text-neutral-500">Reference</dt><dd className="font-mono">{proof.referenceNo}</dd>
          <dt className="text-neutral-500">Amount submitted</dt><dd className="font-semibold">{formatMoney(proof.amount, proof.currency)}</dd>
          <dt className="text-neutral-500">Transfer date</dt><dd>{proof.transferredAt ? formatDate(proof.transferredAt) : "—"}</dd>
          <dt className="text-neutral-500">Submitted</dt><dd>{formatDate(proof.createdAt)}</dd>
          <dt className="text-neutral-500">Status</dt><dd><Badge label={PROOF_STATUS[proof.status].label} color={PROOF_STATUS[proof.status].color} /></dd>
          {proof.receivedAmount && <><dt className="text-neutral-500">Verified amount</dt><dd className="font-semibold">{formatMoney(proof.receivedAmount, proof.currency)}</dd></>}
          {proof.note && <><dt className="text-neutral-500">Agent note</dt><dd>{proof.note}</dd></>}
          {proof.reviewNote && <><dt className="text-neutral-500">Review note</dt><dd>{proof.reviewNote}</dd></>}
        </dl>
        <Btn variant="outline" size="sm" onClick={() => staff.openFile(`payment-proofs/${proof.id}/receipt`).catch((e) => setLocalError(errorMessage(e)))}>View receipt ({proof.fileName})</Btn>
        {pending && canEdit && !rejecting && (
          <div className="space-y-3 border-t border-neutral-100 pt-3">
            <Input label={`Amount actually received (${proof.currency})`} type="number" min={0} step="0.01" value={received} onChange={(e) => setReceived(e.target.value)} hint="Check it against your bank or remittance statement. Enter less than submitted if only part arrived." />
            <Input label="Note to agent (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        )}
        {pending && canEdit && rejecting && <Textarea label="Reason (shown to the agent)" value={reason} onChange={(e) => setReason(e.target.value)} />}
      </div>
    </Modal>
  );
}
