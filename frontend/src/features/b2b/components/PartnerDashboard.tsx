"use client";

import { useState } from "react";
import { errorMessage, portal, useAction, useQuery } from "../lib/api";
import { docTypeLabel, formatDate, formatMoney } from "../lib/format";
import { PartnerStatusBadge, RoleBadge } from "./badges";
import { KycFilePicker, newKycRow, validateKycRows, type KycRow } from "./KycFilePicker";
import { Alert, Badge, Btn, Card, Centered, PageHeader, Spinner } from "./ui";
import { useIsPartnerAdmin } from "./session";
import type { MyPartner } from "../types";

function StatusBanner({ p }: { p: MyPartner }) {
  switch (p.status) {
    case "PENDING_KYC": return <Alert variant="info" title="Application under review">Our team is reviewing your KYC documents. You&apos;ll get full access once your agency is approved. You can add more documents below.</Alert>;
    case "REJECTED": return <Alert variant="error" title="Application rejected">{p.rejectionReason ?? "No reason was given."} Upload corrected documents below to resubmit for review.</Alert>;
    case "SUSPENDED": return <Alert variant="warning" title="Account suspended">{p.rejectionReason ?? "Your agency account is suspended."} Please contact us to restore access.</Alert>;
    default: return <Alert variant="success" title="Account active">Welcome, {p.tradeName ?? p.legalName}. Your {p.tier.name} tier is active.</Alert>;
  }
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-neutral-200 p-4"><p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</p><p className="mt-1 text-xl font-semibold text-neutral-900">{value}</p></div>;
}

export function PartnerDashboard() {
  const isAdmin = useIsPartnerAdmin();
  const { data: p, error, loading, reload } = useQuery<MyPartner>("partner-me", () => portal.get<MyPartner>("partner/me"));
  const [rows, setRows] = useState<KycRow[]>([newKycRow()]);
  const [formError, setFormError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const upload = useAction((form: FormData) => portal.upload("onboarding/kyc-documents", form), { success: "Documents submitted" });

  if (loading) return <Centered><Spinner /></Centered>;
  if (error || !p) return <Alert variant="error">{error ?? "Could not load your profile"}</Alert>;

  const canSubmitKyc = isAdmin && (p.status === "PENDING_KYC" || p.status === "REJECTED");
  const w = p.wallet;

  const submit = async () => {
    const problem = validateKycRows(rows, { requireOne: true });
    if (problem) return setFormError(problem);
    setFormError(null);
    const form = new FormData();
    for (const r of rows) { form.append("docTypes", r.docType); form.append("documents", r.file as File); }
    if (await upload.run(form)) { setRows([newKycRow()]); reload(); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={p.tradeName ?? p.legalName} action={<PartnerStatusBadge status={p.status} />} />
      <StatusBanner p={p} />

      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-neutral-600">
          <span className="font-mono text-neutral-900">{p.partnerCode}</span>
          <Badge label={`${p.tier.name} tier`} color="indigo" />
          <span>Your role:</span><RoleBadge role={p.myRole} />
        </div>
        {p.status === "ACTIVE" ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Wallet balance" value={formatMoney(w.walletBalance, w.currency)} />
            <Stat label="Credit available" value={formatMoney(w.creditAvailable, w.currency)} />
            <Stat label="Credit used / limit" value={`${formatMoney(w.creditUsed, w.currency)} / ${formatMoney(w.creditLimit, w.currency)}`} />
          </div>
        ) : <p className="text-sm text-neutral-500">Wallet and credit details appear here once your agency is active.</p>}
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold text-neutral-900">KYC documents</h2>
        {p.kycDocuments.length === 0 ? <p className="text-sm text-neutral-500">No documents submitted yet.</p> : (
          <ul className="divide-y divide-neutral-100">
            {p.kycDocuments.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-neutral-900">{docTypeLabel(d.docType)}</span>
                  <span className="text-neutral-500">{d.fileName}</span>
                  <span className="text-xs text-neutral-400">{formatDate(d.createdAt)}</span>
                </div>
                <div className="flex items-center gap-3">
                  {d.isVerified ? <Badge label="Verified" color="green" /> : d.notes ? <Badge label="Needs attention" color="red" /> : <Badge label="Pending" color="yellow" />}
                  {isAdmin && <Btn variant="ghost" size="sm" onClick={() => portal.openFile(`kyc-documents/${d.id}/file`).catch((e) => setFileError(errorMessage(e)))}>View</Btn>}
                </div>
                {d.notes && !d.isVerified && <p className="w-full text-xs text-red-600">Reviewer note: {d.notes}</p>}
              </li>
            ))}
          </ul>
        )}
        {fileError && <div className="mt-3"><Alert variant="error" onClose={() => setFileError(null)}>{fileError}</Alert></div>}

        {canSubmitKyc && (
          <div className="mt-5 space-y-3 border-t border-neutral-100 pt-4">
            <h3 className="text-sm font-semibold text-neutral-900">{p.status === "REJECTED" ? "Resubmit documents" : "Add documents"}</h3>
            {(formError ?? upload.error) && <Alert variant="error" onClose={() => { setFormError(null); upload.clearError(); }}>{formError ?? upload.error}</Alert>}
            <KycFilePicker rows={rows} onChange={setRows} disabled={upload.pending} />
            <Btn onClick={submit} loading={upload.pending}>{p.status === "REJECTED" ? "Resubmit for review" : "Upload documents"}</Btn>
          </div>
        )}
        {!isAdmin && <p className="mt-3 text-xs text-neutral-500">Only an agency admin can view or submit KYC documents.</p>}
      </Card>
    </div>
  );
}
