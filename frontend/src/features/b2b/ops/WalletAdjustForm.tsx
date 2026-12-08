"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { staff, useAction, useQuery } from "../lib/api";
import { Alert, Centered, Input, Select, Spinner } from "../components/ui";
import { FormPage, Section } from "../components/FormPage";
import type { AdminPartnerRow, RecordSettlementInput } from "../types";
import { Needs } from "./common";

const BACK = "/b2b/ops/settlements";

export function WalletAdjustView() { return <Needs perm="update:b2b_finance"><Loader /></Needs>; }

function Loader() {
  const { partnerId } = useParams<{ partnerId: string }>();
  const q = useQuery<AdminPartnerRow>(`ops-partner:${partnerId}`, () => staff.get<AdminPartnerRow>(`partners/${partnerId}`));
  if (q.error) return <Alert variant="error">{q.error}</Alert>;
  if (!q.data) return <Centered><Spinner /></Centered>;
  return <Form partner={q.data} />;
}

function Form({ partner }: { partner: AdminPartnerRow }) {
  const router = useRouter();
  const record = useAction((body: RecordSettlementInput) => staff.send<{ replayed: boolean }>("POST", `partners/${partner.id}/settlements`, body));
  const [direction, setDirection] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [ref, setRef] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    const n = Number(amount);
    if (!(n > 0)) return setError("Enter an amount greater than zero.");
    if (description.trim().length < 3) return setError("Add a short description.");
    const body: RecordSettlementInput = { kind: "ADJUSTMENT", amount: n, account: "WALLET", direction, description: description.trim(), ...(ref.trim() ? { settlementRef: ref.trim() } : {}) };
    if (await record.run(body)) router.push(BACK);
  };

  return (
    <FormPage title="Wallet adjustment" subtitle={`${partner.legalName} · ${partner.partnerCode}`} crumbs={[{ label: "Settlements", href: BACK }, { label: "Adjust wallet" }]}
      error={error ?? record.error} backHref={BACK} saveLabel="Post entry" saving={record.pending} onSave={submit}>
      <Section title="Adjustment" hint="Posts an immutable ledger entry to this partner's wallet.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Direction" value={direction} options={[{ value: "CREDIT", label: "Add to wallet (+)" }, { value: "DEBIT", label: "Deduct from wallet (−)" }]} onChange={(e) => setDirection(e.target.value as "CREDIT" | "DEBIT")} />
          <Input label={`Amount (${partner.currency})`} type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <div className="sm:col-span-2"><Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="sm:col-span-2"><Input label="Settlement reference (optional)" value={ref} onChange={(e) => setRef(e.target.value)} hint="Bank/transaction id. Re-submitting the same reference can never post twice." /></div>
        </div>
      </Section>
    </FormPage>
  );
}
