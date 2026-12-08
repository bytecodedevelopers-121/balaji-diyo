"use client";

import { useState, type ReactNode } from "react";
import { Building2, CreditCard, Gauge, Wallet } from "lucide-react";
import { errorMessage, portal, useAction, useQuery } from "../lib/api";
import { docTypeLabel, formatDate, formatMoney } from "../lib/format";
import { PartnerStatusBadge, RoleBadge } from "./badges";
import { KycFilePicker, newKycRow, validateKycRows, type KycRow } from "./KycFilePicker";
import { Alert, Badge, Btn, Card, Centered, EntityHeader, PageHeader, Spinner, StatCard } from "./ui";
import { useIsPartnerAdmin } from "./session";
import type { MyPartner } from "../types";

function Item({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-neutral-900">{value || "—"}</dd>
    </div>
  );
}

/** Everything we hold about the agency: details, account standing and the documents on file. */
export function ProfileView() {
  const isAdmin = useIsPartnerAdmin();
  const { data: p, error, loading, reload } = useQuery<MyPartner>("partner-me", () => portal.get<MyPartner>("partner/me"));
  const [rows, setRows] = useState<KycRow[]>([newKycRow()]);
  const [formError, setFormError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const upload = useAction((form: FormData) => portal.upload("onboarding/kyc-documents", form), { success: "Documents submitted" });

  if (loading) return <Centered><Spinner /></Centered>;
  if (error || !p) return <Alert variant="error">{error ?? "Could not load your profile"}</Alert>;

  const w = p.wallet;
  const canSubmitKyc = isAdmin && (p.status === "PENDING_KYC" || p.status === "REJECTED");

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
      <PageHeader title="Agency profile" subtitle="Your agency's details and the documents we hold on file." />
      <EntityHeader
        title={p.tradeName ?? p.legalName}
        icon={Building2}
        pills={<><PartnerStatusBadge status={p.status} /><RoleBadge role={p.myRole} /></>}
        meta={<span className="font-mono">{p.partnerCode}</span>}
      />

      {p.status === "REJECTED" && <Alert variant="error" title="Application rejected">{p.rejectionReason ?? "No reason was given."} Upload corrected documents below to resubmit for review.</Alert>}
      {p.status === "SUSPENDED" && <Alert variant="warning" title="Account suspended">{p.rejectionReason ?? "Your agency account is suspended."} Please contact us to restore access.</Alert>}
      {p.status === "PENDING_KYC" && <Alert variant="info" title="Application under review">Our team is reviewing your documents. You can add more below.</Alert>}

      <Card>
        <h2 className="mb-4 font-semibold text-neutral-900">Agency details</h2>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Item label="Legal name" value={p.legalName} />
          <Item label="Trade name" value={p.tradeName} />
          <Item label="Partner code" value={<span className="font-mono">{p.partnerCode}</span>} />
          <Item label="Email" value={p.email} />
          <Item label="Phone" value={p.phone} />
          <Item label="Website" value={p.website} />
          <Item label="Country" value={p.country} />
          <Item label="City" value={p.city} />
          <Item label="Address" value={p.address} />
          <Item label="Tax / registration no." value={p.taxOrRegNumber} />
          <Item label="Settlement currency" value={p.currency} />
          <Item label="KYC verified" value={p.kycVerifiedAt ? formatDate(p.kycVerifiedAt) : null} />
          <Item label="Member since" value={formatDate(p.createdAt)} />
        </dl>
      </Card>

      {p.status === "ACTIVE" && (
        <Card>
          <h2 className="mb-4 font-semibold text-neutral-900">Account</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Wallet balance" tone="blue" icon={Wallet} value={formatMoney(w.walletBalance, w.currency)} />
            <StatCard label="Credit available" tone="green" icon={CreditCard} value={formatMoney(w.creditAvailable, w.currency)} />
            <StatCard label="Credit used / limit" tone="amber" icon={Gauge} value={`${formatMoney(w.creditUsed, w.currency)} / ${formatMoney(w.creditLimit, w.currency)}`} />
          </div>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-semibold text-neutral-900">Documents</h2>
        {p.kycDocuments.length === 0 ? <p className="text-sm text-neutral-500">No documents on file yet.</p> : (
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
        {!isAdmin && <p className="mt-3 text-xs text-neutral-500">Only an agency admin can view or submit documents.</p>}
      </Card>
    </div>
  );
}
