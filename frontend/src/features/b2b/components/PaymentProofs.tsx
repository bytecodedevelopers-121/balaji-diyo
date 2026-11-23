"use client";

import { useState } from "react";
import { portal, useAction, useQuery, type Page } from "../lib/api";
import { PROOF_STATUS, formatDate, formatMoney } from "../lib/format";
import { Alert, Badge, Btn, DataTable, Input, Modal, Pager, Select, Textarea, type Column } from "./ui";
import { PAYMENT_METHODS, type PaymentMethod, type PaymentProof } from "../types";

const MAX_BYTES = 10 * 1024 * 1024;
const methodLabel = (m: PaymentMethod) => PAYMENT_METHODS.find((x) => x.value === m)?.label ?? m;

/** Submit a transfer receipt for finance to verify; the wallet is credited only after approval. */
export function SubmitProofModal({ open, onClose, onDone, booking }: { open: boolean; onClose: () => void; onDone: () => void; booking?: { id: string; reference: string; outstanding: string } }) {
  const instructions = useQuery<{ instructions: string | null }>(open ? "proof-instructions" : null, () => portal.get("payments/instructions"));
  const [f, setF] = useState({ method: "BANK_TRANSFER" as PaymentMethod, referenceNo: "", amount: "", transferredAt: "", note: "" });
  const [file, setFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const submit = useAction((form: FormData) => portal.upload<PaymentProof>("payments/proofs", form), { success: "Submitted for verification" });

  const reset = () => { setF({ method: "BANK_TRANSFER", referenceNo: "", amount: "", transferredAt: "", note: "" }); setFile(null); setFormError(null); submit.clearError(); };
  const close = () => { reset(); onClose(); };

  const send = async () => {
    setFormError(null);
    if (f.referenceNo.trim().length < 4) return setFormError("Enter the transaction or reference number from your receipt.");
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(f.amount.trim()) || Number(f.amount) <= 0) return setFormError("Enter the amount you sent (USD, up to 2 decimals).");
    if (!file) return setFormError("Attach your receipt (PDF, JPG, PNG or WebP).");
    if (file.size > MAX_BYTES) return setFormError("The receipt is larger than 10 MB.");
    if (booking && Number(f.amount) > Number(booking.outstanding)) return setFormError(`Only ${formatMoney(booking.outstanding)} is still due on ${booking.reference}.`);
    const form = new FormData();
    form.append("method", f.method);
    form.append("referenceNo", f.referenceNo.trim());
    form.append("amount", f.amount.trim());
    if (booking) form.append("bookingId", booking.id);
    if (f.transferredAt) form.append("transferredAt", f.transferredAt);
    if (f.note.trim()) form.append("note", f.note.trim());
    form.append("receipt", file);
    if (await submit.run(form)) { reset(); onDone(); onClose(); }
  };

  return (
    <Modal open={open} onClose={close} title={booking ? `Submit a payment for ${booking.reference}` : "Submit a payment you made"} wide footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={close}>Cancel</Btn><Btn onClick={send} loading={submit.pending}>Submit for verification</Btn></div>}>
      <div className="space-y-4">
        <Alert variant="info" title="How this works">
          Pay by bank transfer, UPI, remittance or a wallet app, then submit the receipt here. Our finance team verifies it and {booking ? <>applies the verified amount to <strong>{booking.reference}</strong></> : "adds the verified amount to your wallet"} — usually within a couple of office hours.
          {instructions.data?.instructions && <pre className="mt-2 whitespace-pre-wrap font-sans text-sm">{instructions.data.instructions}</pre>}
        </Alert>
        {(formError ?? submit.error) && <Alert variant="error">{formError ?? submit.error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Payment method" required value={f.method} options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))} onChange={(e) => setF({ ...f, method: e.target.value as PaymentMethod })} />
          <Input label="Transaction / reference no." required value={f.referenceNo} maxLength={100} onChange={(e) => setF({ ...f, referenceNo: e.target.value })} hint="UTR, control number or bank reference" />
          <Input label="Amount sent (USD)" required type="number" min={0.01} step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          <Input label="Date of transfer" type="date" value={f.transferredAt} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setF({ ...f, transferredAt: e.target.value })} />
        </div>
        <div>
          <label htmlFor="proof-file" className="mb-1.5 block text-sm font-medium text-neutral-700">Receipt <span className="text-red-500">*</span></label>
          <input id="proof-file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm text-neutral-700 file:mr-3 file:rounded-lg file:border-0 file:bg-neutral-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-neutral-200" />
          <p className="mt-1 text-xs text-neutral-500">PDF, JPG, PNG or WebP · max 10 MB</p>
        </div>
        <Textarea label="Note (optional)" value={f.note} maxLength={500} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </div>
    </Modal>
  );
}

/** The agency's own submissions with their verification status. */
export function ProofHistory({ refreshKey }: { refreshKey: number }) {
  const [page, setPage] = useState(1);
  const { data, loading } = useQuery<Page<PaymentProof>>(`proofs:${page}:${refreshKey}`, () => portal.get("payments/proofs", { page, perPage: 5 }), { refetchMs: 60_000 });

  const columns: Column<PaymentProof>[] = [
    { key: "date", header: "Submitted", render: (p) => <span className="whitespace-nowrap text-neutral-600">{formatDate(p.createdAt)}</span> },
    { key: "method", header: "Method", render: (p) => methodLabel(p.method) },
    { key: "ref", header: "Reference", render: (p) => <div><span className="font-mono text-xs text-neutral-800">{p.referenceNo}</span>{p.bookingRef && <p className="text-xs text-neutral-500">for {p.bookingRef}</p>}</div> },
    { key: "amt", header: "Sent", render: (p) => formatMoney(p.amount, p.currency) },
    { key: "recv", header: "Verified", render: (p) => (p.receivedAmount ? formatMoney(p.receivedAmount, p.currency) : "—") },
    {
      key: "status", header: "Status",
      render: (p) => (
        <div>
          <Badge label={PROOF_STATUS[p.status].label} color={PROOF_STATUS[p.status].color} />
          {p.reviewNote && <p className="mt-1 max-w-[16rem] text-xs text-neutral-500">{p.reviewNote}</p>}
        </div>
      ),
    },
    { key: "file", header: "Receipt", render: (p) => <button type="button" className="text-sm text-(--b2b-accent) hover:underline" onClick={() => void portal.openFile(`payments/proofs/${p.id}/receipt`)}>View</button> },
  ];

  if (!loading && (data?.items.length ?? 0) === 0 && page === 1) return null;
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold text-neutral-900">Submitted payments</h2>
      <DataTable columns={columns} rows={data?.items ?? []} loading={loading} empty="No submitted payments" />
      {data && <Pager page={data.meta.currentPage} totalPages={data.meta.totalPages} onChange={setPage} />}
    </div>
  );
}
