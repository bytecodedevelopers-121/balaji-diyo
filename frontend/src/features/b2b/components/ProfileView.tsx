"use client";

import { useState, type ReactNode } from "react";
import { Building2 } from "lucide-react";
import { errorMessage, portal, useQuery } from "../lib/api";
import { docTypeLabel, formatDate } from "../lib/format";
import { PartnerStatusBadge, RoleBadge } from "./badges";
import { Alert, Badge, Btn, Card, Centered, EntityHeader, PageHeader, Spinner } from "./ui";
import { DueStats } from "./DueStats";
import { AgencyDocumentUpload } from "./AgencyDocumentUpload";
import { useCan, useIsPartnerAdmin } from "./session";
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
  const canUpload = useCan("update:portal_account");
  const { data: p, error, loading, reload } = useQuery<MyPartner>("partner-me", () => portal.get<MyPartner>("partner/me"));
  const [fileError, setFileError] = useState<string | null>(null);

  if (loading && !p) return <Centered><Spinner /></Centered>;
  if (!p) return <Alert variant="error">{error ?? "Could not load your profile"}</Alert>;

  return (
    <div className="space-y-6">
      <PageHeader title="Agency profile" subtitle="Your agency's details and the documents we hold on file." />
      <EntityHeader
        title={p.tradeName ?? p.legalName}
        icon={Building2}
        pills={<><PartnerStatusBadge status={p.status} /><RoleBadge role={p.myRole} /></>}
        meta={<span className="font-mono">{p.partnerCode}</span>}
      />

      {p.status === "SUSPENDED" && <Alert variant="warning" title="Account suspended">{p.rejectionReason ?? "Your agency account is suspended."} Please contact us to restore access.</Alert>}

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
          <Item label="Member since" value={formatDate(p.createdAt)} />
        </dl>
      </Card>

      {p.status === "ACTIVE" && (
        <Card>
          <h2 className="mb-4 font-semibold text-neutral-900">Account</h2>
          <DueStats />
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
        {error && <div className="mt-3"><Alert variant="error">Could not refresh the list: {error}</Alert></div>}
        {fileError && <div className="mt-3"><Alert variant="error" onClose={() => setFileError(null)}>{fileError}</Alert></div>}
        {canUpload && p.status === "ACTIVE" && <AgencyDocumentUpload onUploaded={reload} />}
        {!isAdmin && <p className="mt-3 text-xs text-neutral-500">Only an agency admin can view documents.</p>}
      </Card>
    </div>
  );
}
