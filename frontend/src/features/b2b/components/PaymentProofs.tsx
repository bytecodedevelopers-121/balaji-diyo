"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, ChevronDown, Clock, FileText, Landmark, Undo2, UploadCloud, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { portal, useAction, useQuery, type Page } from "../lib/api";
import { PROOF_STATUS, formatDate, formatMoney } from "../lib/format";
import { Alert, Badge, Btn, DataTable, Input, Modal, Pager, Select, Textarea, type Column } from "./ui";
import { PaymentStatusBadge } from "./badges";
import { PAYMENT_METHODS, type B2BBooking, type PaymentMethod, type PaymentProof } from "../types";

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const methodLabel = (m: PaymentMethod) => PAYMENT_METHODS.find((x) => x.value === m)?.label ?? m;

/** What each channel calls its transaction id — shown as the reference field's hint. */
const REFERENCE_HINT: Record<PaymentMethod, string> = {
  BANK_TRANSFER: "UTR / bank transaction reference from your bank slip",
  IME_REMITTANCE: "IME control number (PIN) from the remittance receipt",
  ESEWA: "eSewa transaction code",
  KHALTI: "Khalti transaction ID",
  FONEPAY: "Fonepay trace / transaction ID",
  OTHER: "Any reference that identifies this payment",
};

// Money is compared in integer cents so 0.1 + 0.2 style float errors can never block or allow a payment.
export const toCents = (v: string | number | null | undefined) => Math.round(Number(v ?? 0) * 100);
export const fromCents = (c: number) => (c / 100).toFixed(2);
const fileSize = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const today = () => new Date().toISOString().slice(0, 10);

type ProofForm = { method: PaymentMethod; referenceNo: string; amount: string; transferredAt: string; note: string };
type FieldErrors = Partial<Record<keyof ProofForm | "file", string>>;
const EMPTY: () => ProofForm = () => ({ method: "BANK_TRANSFER", referenceNo: "", amount: "", transferredAt: today(), note: "" });

export type BookingBalance = { total: number; paid: number; pending: number; outstanding: number; payable: number; pendingCount: number; installments: number };

/**
 * Where a booking stands, in cents: verified payments, receipts still being checked, and what can still be paid.
 * `excludeProofId` leaves one receipt out of "pending" — staff reviewing it see the balance before it.
 */
export function bookingBalance(detail: B2BBooking | undefined, fallbackOutstanding: string, excludeProofId?: string): BookingBalance {
  const outstanding = toCents(detail?.outstanding ?? fallbackOutstanding);
  const paid = toCents(detail?.amountPaid);
  const total = detail ? toCents(detail.netPayable ?? 0) : outstanding;
  const pendingProofs = (detail?.proofs ?? []).filter((p) => p.status === "PENDING" && p.id !== excludeProofId);
  const pending = pendingProofs.reduce((s, p) => s + toCents(p.amount), 0);
  const installments = (detail?.payments ?? []).filter((p) => p.direction === "IN").length;
  return { total, paid, pending, outstanding, payable: Math.max(0, outstanding - pending), pendingCount: pendingProofs.length, installments };
}

export function BalanceSummary({ b, cur, detail, amountCents, amountLabel = "This payment", pendingLabel = "Awaiting verification" }: { b: BookingBalance; cur: string; detail?: B2BBooking; amountCents: number; amountLabel?: string; pendingLabel?: string }) {
  const pct = (c: number) => (b.total > 0 ? Math.min(100, (c / b.total) * 100) : 0);
  const thisPayment = Math.min(Math.max(amountCents, 0), b.payable);
  const settledPct = Math.round(pct(b.paid));
  return (
    <section aria-label="Booking balance" className="rounded-xl border border-neutral-200 bg-neutral-50/60">
      {detail && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-neutral-900">{detail.package?.title ?? "Booking"}</p>
            <p className="text-xs text-neutral-500">Departs {formatDate(detail.startDate)}{b.installments > 0 && ` · ${b.installments} payment${b.installments > 1 ? "s" : ""} received`}</p>
          </div>
          <PaymentStatusBadge status={detail.paymentStatus} />
        </div>
      )}
      <dl className="grid grid-cols-2 divide-neutral-200 sm:grid-cols-4 sm:divide-x">
        <Stat label="Booking total" value={formatMoney(fromCents(b.total), cur)} />
        <Stat label="Paid & verified" value={formatMoney(fromCents(b.paid), cur)} tone="text-green-700" />
        <Stat label={pendingLabel} value={formatMoney(fromCents(b.pending), cur)} tone={b.pending > 0 ? "text-amber-700" : undefined} note={b.pendingCount > 0 ? `${b.pendingCount} receipt${b.pendingCount > 1 ? "s" : ""}` : undefined} />
        <Stat label="Remaining to pay" value={formatMoney(fromCents(b.payable), cur)} strong />
      </dl>
      <div className="px-4 pb-4">
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-neutral-200" role="img" aria-label={`${settledPct}% paid`}>
          <span className="h-full bg-green-600 transition-all" style={{ width: `${pct(b.paid)}%` }} />
          <span className="h-full bg-amber-400 transition-all" style={{ width: `${pct(b.pending)}%` }} />
          <span className="h-full bg-(--b2b-accent)/70 transition-all" style={{ width: `${pct(thisPayment)}%` }} />
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500">
          <Legend className="bg-green-600" label={`Paid ${settledPct}%`} />
          {b.pending > 0 && <Legend className="bg-amber-400" label={pendingLabel} />}
          {thisPayment > 0 && <Legend className="bg-(--b2b-accent)/70" label={amountLabel} />}
        </div>
      </div>
    </section>
  );
}

const Stat = ({ label, value, note, tone, strong }: { label: string; value: string; note?: string; tone?: string; strong?: boolean }) => (
  <div className={cn("px-4 py-3", strong && "bg-white")}>
    <dt className="text-xs font-medium text-neutral-500">{label}</dt>
    <dd className={cn("mt-0.5 tabular-nums", strong ? "text-lg font-semibold text-neutral-900" : "text-base font-medium text-neutral-800", tone)}>{value}</dd>
    {note && <dd className="text-xs text-neutral-500">{note}</dd>}
  </div>
);
const Legend = ({ className, label }: { className: string; label: string }) => <span className="inline-flex items-center gap-1.5"><span className={cn("size-2 rounded-full", className)} />{label}</span>;

export type HistoryRow =
  | { kind: "payment"; key: string; id: string; at: string; title: string; ref: string; amount: string; direction: "IN" | "OUT"; receiptNo: string }
  | { kind: "proof"; key: string; id: string; at: string; title: string; ref: string; amount: string; status: "PENDING" | "REJECTED"; note: string | null; fileName: string };

/** Every money movement on a booking, newest first: verified payments, refunds, and receipts pending or rejected. */
export function paymentHistoryRows(detail: B2BBooking): HistoryRow[] {
  return [
    ...(detail.payments ?? []).map((p): HistoryRow => ({
      kind: "payment", key: `pay:${p.id}`, id: p.id, at: p.createdAt, ref: p.receiptNo, amount: p.amount, direction: p.direction, receiptNo: p.receiptNo,
      title: p.direction === "OUT" ? "Refund" : p.source === "WALLET" ? "Paid from wallet" : "Bank transfer",
    })),
    // Approved receipts already appear above as the payment they created.
    ...(detail.proofs ?? []).filter((p) => p.status !== "APPROVED").map((p): HistoryRow => ({
      kind: "proof", key: `proof:${p.id}`, id: p.id, at: p.createdAt, title: methodLabel(p.method), ref: p.referenceNo, amount: p.amount,
      status: p.status as "PENDING" | "REJECTED", note: p.reviewNote, fileName: p.fileName,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

export function PaymentHistory({ detail, cur, highlightProofId, title = "Payments on this booking", action, empty }: { detail: B2BBooking; cur: string; highlightProofId?: string; title?: string; action?: (r: HistoryRow) => ReactNode; empty?: ReactNode }) {
  const rows = paymentHistoryRows(detail);
  if (rows.length === 0 && !empty) return null;
  return (
    <section aria-label={title} className="space-y-2">
      <h3 className="text-sm font-semibold text-neutral-900">{title}</h3>
      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 px-4 py-6 text-center text-sm text-neutral-500">{empty}</div>
      ) : (
        <ul className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200">
          {rows.map((r) => {
            const current = r.kind === "proof" && r.id === highlightProofId;
            const rejected = r.kind === "proof" && r.status === "REJECTED";
            const refund = r.kind === "payment" && r.direction === "OUT";
            const Icon = refund ? Undo2 : r.kind === "payment" ? CheckCircle2 : rejected ? XCircle : Clock;
            return (
              <li key={r.key} className={cn("flex items-start gap-3 px-4 py-3", current && "bg-amber-50/70")}>
                <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", refund ? "bg-purple-50 text-purple-600" : r.kind === "payment" ? "bg-green-50 text-green-600" : rejected ? "bg-red-50 text-red-500" : "bg-amber-50 text-amber-600")}>
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-neutral-900">
                    {r.title}
                    {current && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">This receipt</span>}
                  </p>
                  <p className="truncate text-xs text-neutral-500">{formatDate(r.at)} · <span className="font-mono">{r.ref}</span></p>
                  {rejected && r.note && <p className="mt-1 text-xs text-red-600">Rejected: {r.note}</p>}
                  {action && <div className="mt-1.5 flex flex-wrap gap-3 text-xs">{action(r)}</div>}
                </div>
                <div className="shrink-0 text-right">
                  <p className={cn("text-sm font-semibold tabular-nums", rejected ? "text-neutral-400 line-through" : refund ? "text-purple-700" : "text-neutral-900")}>
                    {refund ? "−" : ""}{formatMoney(r.amount, cur)}
                  </p>
                  {r.kind === "proof"
                    ? <Badge label={PROOF_STATUS[r.status].label} color={PROOF_STATUS[r.status].color} />
                    : <Badge label={refund ? "Refunded" : "Verified"} color={refund ? "purple" : "green"} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Small text-style action used in history rows. */
export const LinkBtn = ({ children, onClick, href }: { children: ReactNode; onClick?: () => void; href?: string }) =>
  href
    ? <a href={href} target="_blank" rel="noreferrer" className="font-medium text-(--b2b-accent) hover:underline">{children}</a>
    : <button type="button" onClick={onClick} className="font-medium text-(--b2b-accent) hover:underline">{children}</button>;

function ReceiptDrop({ file, onChange, error }: { file: File | null; onChange: (f: File | null) => void; error?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const preview = useMemo(() => (file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const pick = (f: File | undefined | null) => { onChange(f ?? null); if (inputRef.current) inputRef.current.value = ""; };

  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-neutral-700">Receipt <span className="text-red-500">*</span></p>
      <input ref={inputRef} id="proof-file" type="file" accept={ACCEPT.join(",")} className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
      {file ? (
        <div className={cn("flex items-center gap-3 rounded-xl border bg-white p-3", error ? "border-red-300" : "border-neutral-200")}>
          {preview
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={preview} alt="" className="size-12 shrink-0 rounded-lg border border-neutral-200 object-cover" />
            : <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600"><FileText className="size-6" aria-hidden="true" /></span>}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-neutral-900">{file.name}</p>
            <p className="text-xs text-neutral-500">{fileSize(file.size)} · {file.type.replace("application/", "").replace("image/", "").toUpperCase()}</p>
          </div>
          <Btn type="button" size="sm" variant="secondary" onClick={() => inputRef.current?.click()}>Replace</Btn>
          <button type="button" aria-label="Remove receipt" onClick={() => pick(null)} className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"><X className="size-4" /></button>
        </div>
      ) : (
        <label
          htmlFor="proof-file"
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]); }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors",
            over ? "border-(--b2b-accent) bg-red-50/40" : error ? "border-red-300 bg-red-50/30" : "border-neutral-300 hover:border-neutral-400 hover:bg-neutral-50",
          )}
        >
          <UploadCloud className="size-7 text-neutral-400" aria-hidden="true" />
          <span className="text-sm text-neutral-700"><span className="font-medium text-(--b2b-accent)">Click to upload</span> or drag and drop</span>
          <span className="text-xs text-neutral-500">PDF, JPG, PNG or WebP · max 10 MB</span>
        </label>
      )}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

/** Submit a transfer receipt for finance to verify. For a booking it may be one installment of several. */
export function SubmitProofModal({ open, onClose, onDone, booking, detail: given }: { open: boolean; onClose: () => void; onDone: () => void; booking?: { id: string; reference: string; outstanding: string; currency?: string | null }; /** The booking, when the caller already has it loaded. */ detail?: B2BBooking }) {
  const instructions = useQuery<{ instructions: string | null; currency: string }>(open ? "proof-instructions" : null, () => portal.get("payments/instructions"));
  const detailQ = useQuery<B2BBooking>(open && booking && !given ? `proof-booking:${booking.id}` : null, () => portal.get(`bookings/${booking!.id}`));
  const detail = given ?? detailQ.data;
  // Transfers are made in the agency's settlement currency (a booking's own currency is the same).
  const cur = booking?.currency ?? instructions.data?.currency ?? "USD";
  const [f, setF] = useState<ProofForm>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const submit = useAction((form: FormData) => portal.upload<PaymentProof>("payments/proofs", form), { success: "Payment submitted for verification" });
  const balance = useMemo(() => (booking ? bookingBalance(detail, booking.outstanding) : null), [booking, detail]);

  const set = <K extends keyof ProofForm>(k: K, v: ProofForm[K]) => { setF((p) => ({ ...p, [k]: v })); if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined })); };
  const reset = () => { setF(EMPTY()); setFile(null); setErrors({}); submit.clearError(); };
  const close = () => { reset(); onClose(); };

  const amountValid = /^\d{1,7}(\.\d{1,2})?$/.test(f.amount.trim()) && Number(f.amount) > 0;
  const amountCents = amountValid ? toCents(f.amount) : 0;
  const fullyCovered = !!balance && balance.payable === 0;
  const remainingAfter = balance ? balance.payable - amountCents : 0;
  const overBy = balance && amountValid && remainingAfter < 0 ? -remainingAfter : 0;

  const validate = (): FieldErrors => {
    const e: FieldErrors = {};
    if (f.referenceNo.trim().length < 4) e.referenceNo = "Enter the transaction / reference number from your receipt (at least 4 characters).";
    if (!amountValid) e.amount = `Enter the amount you sent in ${cur}, up to 2 decimals.`;
    else if (overBy > 0 && balance) e.amount = balance.pending > 0
      ? `Only ${formatMoney(fromCents(balance.payable), cur)} is left after the ${formatMoney(fromCents(balance.pending), cur)} already awaiting verification.`
      : `Only ${formatMoney(fromCents(balance.payable), cur)} is still due on ${booking?.reference}.`;
    if (f.transferredAt && f.transferredAt > today()) e.transferredAt = "The transfer date cannot be in the future.";
    if (!file) e.file = "Attach the receipt or bank slip for this transfer.";
    else if (!ACCEPT.includes(file.type)) e.file = "Only PDF, JPG, PNG or WebP files are accepted.";
    else if (file.size > MAX_BYTES) e.file = `This file is ${fileSize(file.size)}; the limit is 10 MB.`;
    return e;
  };

  const send = async () => {
    const e = validate();
    setErrors(e);
    if (Object.values(e).some(Boolean) || !file) return;
    const form = new FormData();
    form.append("method", f.method);
    form.append("referenceNo", f.referenceNo.trim());
    form.append("amount", fromCents(amountCents));
    if (booking) form.append("bookingId", booking.id);
    if (f.transferredAt) form.append("transferredAt", f.transferredAt);
    if (f.note.trim()) form.append("note", f.note.trim());
    form.append("receipt", file);
    if (await submit.run(form)) { reset(); onDone(); onClose(); }
  };

  const quick = balance && balance.payable > 0
    ? [{ label: "Full balance", cents: balance.payable }, ...(balance.payable >= 200 ? [{ label: "50%", cents: Math.round(balance.payable / 2) }] : [])]
    : [];

  const footer = (
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-neutral-500">{booking ? "The booking is credited only after our finance team verifies the receipt." : "Your wallet is credited only after our finance team verifies the receipt."}</p>
      <div className="flex shrink-0 justify-end gap-2">
        <Btn variant="secondary" onClick={close} disabled={submit.pending}>Cancel</Btn>
        <Btn onClick={send} loading={submit.pending} disabled={fullyCovered || (!!booking && detailQ.loading)}>
          {amountValid ? `Submit ${formatMoney(fromCents(amountCents), cur)}` : "Submit for verification"}
        </Btn>
      </div>
    </div>
  );

  return (
    <Modal open={open} onClose={close} title={booking ? `Pay booking ${booking.reference}` : "Submit a payment you made"} wide footer={footer}>
      <div className="space-y-6">
        {balance && (detail
          ? <BalanceSummary b={balance} cur={cur} detail={detail} amountCents={amountCents} />
          : detailQ.loading
            ? <div className="h-36 animate-pulse rounded-xl bg-neutral-100" aria-label="Loading balance" />
            : <Alert variant="warning">Could not load the payment history for {booking?.reference}. {formatMoney(fromCents(balance.outstanding), cur)} is due; receipts already awaiting verification are not shown.</Alert>)}

        {fullyCovered && balance && (
          <Alert variant="warning" title="Nothing left to submit">
            The {formatMoney(fromCents(balance.pending), cur)} already awaiting verification covers the full balance. If a receipt is rejected you can submit a new one here.
          </Alert>
        )}
        {submit.error && <Alert variant="error">{submit.error}</Alert>}

        {instructions.data?.instructions && (
          <details className="group rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-3" open={!balance || balance.installments === 0}>
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-blue-900">
              <span className="inline-flex items-center gap-2"><Landmark className="size-4" aria-hidden="true" />Where to send the money</span>
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-blue-900/90">{instructions.data.instructions}</pre>
          </details>
        )}

        <fieldset disabled={fullyCovered || submit.pending} className="space-y-4 disabled:opacity-60">
          <legend className="mb-3 text-sm font-semibold text-neutral-900">Transfer details</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Input
                label={`Amount sent (${cur})`} required inputMode="decimal" placeholder="0.00" value={f.amount} error={errors.amount}
                onChange={(e) => set("amount", e.target.value.replace(/[^\d.]/g, ""))}
                onBlur={() => amountValid && set("amount", fromCents(toCents(f.amount)))}
                className="tabular-nums"
              />
              {quick.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {quick.map((q) => (
                    <button key={q.label} type="button" onClick={() => set("amount", fromCents(q.cents))}
                      className={cn("rounded-full border px-2.5 py-1 text-xs font-medium transition-colors", amountCents === q.cents ? "border-(--b2b-accent) bg-red-50 text-(--b2b-accent)" : "border-neutral-300 text-neutral-600 hover:border-neutral-400 hover:text-neutral-900")}>
                      {q.label} · {formatMoney(fromCents(q.cents), cur)}
                    </button>
                  ))}
                </div>
              )}
              {balance && amountValid && overBy === 0 && !errors.amount && (
                <p className={cn("mt-2 text-xs", remainingAfter === 0 ? "text-green-700" : "text-neutral-600")}>
                  {remainingAfter === 0
                    ? "Settles this booking in full once verified."
                    : <>Partial payment · <strong className="font-semibold text-neutral-900">{formatMoney(fromCents(remainingAfter), cur)}</strong> will remain due after this.</>}
                </p>
              )}
            </div>
            <Input label="Date of transfer" type="date" value={f.transferredAt} max={today()} error={errors.transferredAt} onChange={(e) => set("transferredAt", e.target.value)} />
            <Select label="Payment method" required value={f.method} options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))} onChange={(e) => set("method", e.target.value as PaymentMethod)} />
            <Input label="Transaction / reference no." required value={f.referenceNo} maxLength={100} autoComplete="off" spellCheck={false} className="font-mono" error={errors.referenceNo} hint={errors.referenceNo ? undefined : REFERENCE_HINT[f.method]} onChange={(e) => set("referenceNo", e.target.value)} />
          </div>
          <ReceiptDrop file={file} error={errors.file} onChange={(x) => { setFile(x); setErrors((e) => ({ ...e, file: undefined })); }} />
          <Textarea label="Note for finance (optional)" placeholder="e.g. Second installment, sent from our company account" value={f.note} maxLength={500} hint={`${f.note.length}/500`} onChange={(e) => set("note", e.target.value)} />
        </fieldset>

        {detail && <PaymentHistory detail={detail} cur={cur} />}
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
