"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, UploadCloud, X } from "lucide-react";
import { portal, useAction, useQuery } from "../lib/api";
import { Alert, Card, Input, PageHeader, Select, Textarea } from "./ui";
import { FormPage, Section } from "./FormPage";
import { useCan, usePortalUser } from "./session";
import { PAYMENT_METHODS, type PaymentMethod, type PaymentProof } from "../types";

const BACK = "/b2b/wallet";
const MAX_BYTES = 10 * 1024 * 1024;
const today = () => new Date().toISOString().slice(0, 10);

/** "Top up wallet": the agency submits a transfer receipt, finance verifies it, then the wallet is credited. */
export function TransferFormView() {
  const router = useRouter();
  const user = usePortalUser();
  const allowed = useCan("create:portal_finance") && user.b2bPartnerStatus === "ACTIVE";
  const instructions = useQuery<{ instructions: string | null; currency: string }>(allowed ? "proof-instructions" : null, () => portal.get("payments/instructions"));
  // Top-ups are made in the agency's settlement currency (the wallet's currency).
  const cur = instructions.data?.currency ?? "USD";
  const [f, setF] = useState({ method: "BANK_TRANSFER" as PaymentMethod, referenceNo: "", amount: "", transferredAt: "", note: "" });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submit = useAction((form: FormData) => portal.upload<PaymentProof>("payments/proofs", form), { success: "Submitted for verification" });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  if (!allowed) return <><PageHeader title="Top up wallet" /><Alert variant="warning">Only an active agency account with payment access can submit a transfer.</Alert></>;

  const send = async () => {
    setError(null);
    if (f.referenceNo.trim().length < 4) return setError("Enter the transaction or reference number from your receipt.");
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(f.amount.trim()) || Number(f.amount) <= 0) return setError(`Enter the amount you sent (${cur}, up to 2 decimals).`);
    if (!file) return setError("Attach your receipt (PDF, JPG, PNG or WebP).");
    if (file.size > MAX_BYTES) return setError("The receipt is larger than 10 MB.");
    const form = new FormData();
    form.append("method", f.method);
    form.append("referenceNo", f.referenceNo.trim());
    form.append("amount", f.amount.trim());
    if (f.transferredAt) form.append("transferredAt", f.transferredAt);
    if (f.note.trim()) form.append("note", f.note.trim());
    form.append("receipt", file);
    if (await submit.run(form)) router.push(BACK);
  };

  return (
    <FormPage
      title="Top up wallet" subtitle="Submit your receipt. Finance verifies it and adds the verified amount to your wallet."
      crumbs={[{ label: "Wallet", href: BACK }, { label: "Top up" }]}
      error={error ?? submit.error} backHref={BACK} saveLabel="Submit for verification" saving={submit.pending} onSave={send}
      extra={instructions.data?.instructions ? (
        <Card className="p-5">
          <h2 className="font-semibold text-neutral-900">Where to pay</h2>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-neutral-700">{instructions.data.instructions}</pre>
        </Card>
      ) : undefined}
    >
      <Section title="Payment details">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Payment method" required value={f.method} options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))} onChange={(e) => set("method", e.target.value as PaymentMethod)} />
          <Input label={`Amount sent (${cur})`} required type="number" min={0.01} step="0.01" value={f.amount} onChange={(e) => set("amount", e.target.value)} />
          <Input label="Transaction / reference no." required value={f.referenceNo} maxLength={100} onChange={(e) => set("referenceNo", e.target.value)} hint="UTR, control number or bank reference" />
          <Input label="Date of transfer" type="date" value={f.transferredAt} max={today()} onChange={(e) => set("transferredAt", e.target.value)} />
        </div>
      </Section>
      <Section title="Receipt" hint="PDF, JPG, PNG or WebP · max 10 MB">
        {file ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-(--b2b-hairline) bg-neutral-50 p-3">
            <span className="flex min-w-0 items-center gap-2 text-sm text-neutral-800"><FileText className="size-4 shrink-0 text-neutral-500" aria-hidden="true" /><span className="truncate">{file.name}</span><span className="shrink-0 text-xs text-neutral-500">{(file.size / 1024).toFixed(0)} KB</span></span>
            <button type="button" aria-label="Remove file" className="rounded p-1 text-neutral-500 hover:bg-neutral-200" onClick={() => setFile(null)}><X className="size-4" aria-hidden="true" /></button>
          </div>
        ) : (
          <label htmlFor="proof-file" className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-neutral-300 px-4 py-8 text-center hover:border-(--b2b-accent) hover:bg-neutral-50">
            <UploadCloud className="size-6 text-neutral-400" aria-hidden="true" />
            <span className="text-sm font-medium text-neutral-800">Choose your receipt <span className="text-red-500">*</span></span>
            <input id="proof-file" type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
        )}
        <div className="mt-4"><Textarea label="Note (optional)" value={f.note} maxLength={500} onChange={(e) => set("note", e.target.value)} /></div>
      </Section>
    </FormPage>
  );
}
