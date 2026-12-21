import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Ban, CalendarDays, CheckCircle2, Circle, Eye, FileText, Globe, Hash, KeyRound, Mail, MapPin, Pencil, Phone, RotateCcw, ShieldCheck, XCircle } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { Tabs } from "@/components/layout/Tabs";
import { Alert } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/Textarea";
import { PageModal as Modal } from "@/components/ui/PageModal";
import { PartnerFinancePanel } from "@/components/b2b/PartnerFinancePanel";
import { PartnerContactsCard } from "@/components/b2b/PartnerContactsCard";
import { PartnerPackagePrices } from "@/components/b2b/PartnerPackagePrices";
import { KycEditDialog, KycUploadForm } from "@/components/b2b/PartnerKycTools";
import { AgencyMark, CardTitle, CopyField, PartnerStatusBadge, RoleBadge } from "@/components/b2b/b2b-ui";
import { docTypeLabel, formatMoney } from "@/components/b2b/b2b-helpers";
import { useAdminPartner, useIssuePasswordReset, usePartnerDecision, useReviewKycDocument } from "@/hooks/queries/useB2B";
import { usePermission } from "@/hooks/usePermission";
import { openKycFile } from "@/services/b2b.service";
import { getDetailedErrorMessage, getErrorMessage } from "@/lib/apiError";
import { formatDate, timeAgo } from "@/lib/formatDate";
import { toast } from "@/lib/toast";
import { cn } from "@/utils";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import type { AdminPartnerDetail, KycDocument } from "@/types/b2b";

type Dialog = { kind: "reject-doc"; doc: KycDocument } | { kind: "reject" } | { kind: "suspend" } | null;
type TabKey = "overview" | "kyc" | "users" | "pricing" | "finance";

const DIALOG_COPY = {
  "reject-doc": { title: "Reject document", body: "The agency sees this note and can upload a replacement.", label: "Reason", cta: "Reject document" },
  reject: { title: "Reject application", body: "The agency can fix the issues and resubmit from their portal.", label: "Reason (shown to the agency)", cta: "Reject application" },
  suspend: { title: "Suspend agency", body: "Their users can no longer sign in or book until the agency is reactivated. Existing bookings are not affected.", label: "Reason (optional, shown to the agency)", cta: "Suspend agency" },
} as const;

// ── Small presentational pieces ─────────────────────────────────────────────

function Detail({ icon: Icon, label, children }: { icon: ComponentType<{ className?: string }>; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-50 text-gray-400"><Icon className="h-4 w-4" /></span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-gray-500">{label}</dt>
        <dd className="mt-0.5 break-words text-sm text-gray-900">{children || <span className="text-gray-400">Not provided</span>}</dd>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <dt className="text-sm text-gray-500">{label}</dt>
      <dd className="text-right text-sm font-semibold text-gray-900">{value}{hint && <span className="block text-[11px] font-normal text-gray-400">{hint}</span>}</dd>
    </div>
  );
}

function Step({ done, title, detail }: { done: boolean; title: string; detail?: string }) {
  return (
    <li className="flex gap-3">
      {done ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-500" /> : <Circle className="mt-0.5 h-5 w-5 shrink-0 text-gray-300" />}
      <div><p className={cn("text-sm font-medium", done ? "text-gray-900" : "text-gray-500")}>{title}</p>{detail && <p className="text-xs text-gray-500">{detail}</p>}</div>
    </li>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-6 w-48" />
      <PageCard><div className="flex items-center gap-4"><Skeleton className="h-16 w-16 rounded-2xl" /><div className="flex-1 space-y-2"><Skeleton className="h-6 w-1/3" /><Skeleton className="h-4 w-1/2" /></div></div></PageCard>
      <Skeleton className="h-10 w-full max-w-lg" />
      <div className="grid gap-6 lg:grid-cols-3"><Skeleton className="h-64 lg:col-span-2" /><Skeleton className="h-64" /></div>
    </div>
  );
}

function docState(d: KycDocument) {
  if (d.isVerified) return { label: "Verified", variant: "green" as const };
  if (d.notes) return { label: "Rejected", variant: "red" as const };
  return { label: "Awaiting review", variant: "yellow" as const };
}

// ── Page ────────────────────────────────────────────────────────────────────

export default function B2BPartnerDetailPage() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const canUpdate = usePermission("update:b2b_partner");
  const { data, isLoading, isError, error } = useAdminPartner(id);
  const review = useReviewKycDocument(id);
  const decide = usePartnerDecision(id);
  const issueReset = useIssuePasswordReset();

  const [dialog, setDialog] = useState<Dialog>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [editDoc, setEditDoc] = useState<KycDocument | null>(null);
  const [resetLink, setResetLink] = useState<{ setupLink: string; email: string } | null>(null);

  const p: AdminPartnerDetail | undefined = data?.data;
  useEffect(() => { if (p) document.title = `${p.legalName} | B2B Partners | ${COMPANY_INFO.name} Admin`; }, [p]);

  if (isLoading) return <DetailSkeleton />;
  if (isError || !p) return (
    <div className="space-y-4">
      <PageHeader title="Agency" backHref={PATHS.B2B_PARTNERS} breadcrumbs={[{ label: "B2B Partners", href: PATHS.B2B_PARTNERS }]} />
      <Alert variant="error" title="Could not load this agency" message={getErrorMessage(error)} />
    </div>
  );

  const showFinance = p.status === "ACTIVE" || p.status === "SUSPENDED";
  const tabs: { value: TabKey; label: string }[] = [
    { value: "overview", label: "Overview" },
    { value: "kyc", label: `KYC documents (${p.kycDocuments.length})` },
    { value: "users", label: `Users (${p.users.length})` },
    { value: "pricing", label: "Pricing" },
    ...(showFinance ? [{ value: "finance" as const, label: "Wallet & credit" }] : []),
  ];
  const rawTab = params.get("tab") as TabKey | null;
  const tab: TabKey = tabs.some((t) => t.value === rawTab) ? (rawTab as TabKey) : "overview";
  const setTab = (t: string) => { const n = new URLSearchParams(params); if (t === "overview") n.delete("tab"); else n.set("tab", t); setParams(n, { replace: true }); };

  const verifiedDocs = p.kycDocuments.filter((d) => d.isVerified).length;
  const pendingDocs = p.kycDocuments.filter((d) => !d.isVerified && !d.notes).length;
  const fail = (e: unknown) => setMsg(getDetailedErrorMessage(e));
  const closeDialog = () => { setDialog(null); setReason(""); };

  const canApprove = p.status === "PENDING_KYC" || p.status === "REJECTED" || p.status === "SUSPENDED";
  const needsDocToApprove = p.status !== "SUSPENDED" && !p.kycVerifiedAt && verifiedDocs === 0;
  const reasonRequired = dialog?.kind !== "suspend";
  const copy = dialog ? DIALOG_COPY[dialog.kind] : null;

  const approve = () => {
    setMsg(null);
    decide.mutate({ status: "ACTIVE" }, { onSuccess: () => toast.success(p.status === "SUSPENDED" ? "Agency reactivated" : "Agency approved and activated"), onError: fail });
  };
  const verifyDoc = (d: KycDocument) => {
    setMsg(null);
    review.mutate({ documentId: d.id, action: "VERIFY" }, { onSuccess: () => toast.success(`${docTypeLabel(d.docType)} verified`), onError: fail });
  };
  const confirmDialog = () => {
    if (!dialog) return;
    setMsg(null);
    if (dialog.kind === "reject-doc") {
      review.mutate({ documentId: dialog.doc.id, action: "REJECT", notes: reason.trim() }, { onSuccess: () => { closeDialog(); toast.success("Document rejected"); }, onError: fail });
    } else {
      decide.mutate(
        { status: dialog.kind === "reject" ? "REJECTED" : "SUSPENDED", rejectionReason: reason.trim() || undefined },
        { onSuccess: () => { closeDialog(); toast.success(dialog.kind === "reject" ? "Application rejected" : "Agency suspended"); }, onError: fail },
      );
    }
  };
  const resetFor = (userId: string) => {
    setMsg(null);
    issueReset.mutate({ partnerId: id, userId }, { onSuccess: (r) => setResetLink({ setupLink: r.data.setupLink, email: r.data.email }), onError: fail });
  };

  const actions = canUpdate && (
    <div className="flex flex-wrap gap-2">
      {p.status === "PENDING_KYC" && <Button variant="outline" size="sm" onClick={() => setDialog({ kind: "reject" })}><XCircle className="mr-1.5 h-4 w-4" />Reject</Button>}
      {p.status === "ACTIVE" && <Button variant="outline" size="sm" onClick={() => setDialog({ kind: "suspend" })}><Ban className="mr-1.5 h-4 w-4" />Suspend</Button>}
      {canApprove && (
        <span title={needsDocToApprove ? "Verify at least one KYC document first" : undefined}>
          <Button size="sm" onClick={approve} isLoading={decide.isPending} disabled={needsDocToApprove}>
            {p.status === "SUSPENDED" ? <><RotateCcw className="mr-1.5 h-4 w-4" />Reactivate</> : <><ShieldCheck className="mr-1.5 h-4 w-4" />Approve &amp; activate</>}
          </Button>
        </span>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={p.legalName} backHref={PATHS.B2B_PARTNERS} breadcrumbs={[{ label: "B2B Partners", href: PATHS.B2B_PARTNERS }, { label: p.partnerCode }]} />

      {/* Identity header */}
      <PageCard>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 gap-4">
            <AgencyMark name={p.legalName} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-bold text-gray-900">{p.legalName}</h2>
                <PartnerStatusBadge status={p.status} />
              </div>
              <p className="mt-0.5 text-sm text-gray-500">{p.tradeName ? <>Trading as <span className="text-gray-700">{p.tradeName}</span> · </> : null}<span className="font-mono text-gray-700">{p.partnerCode}</span></p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-gray-600">
                <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-gray-400" />{[p.city, p.country].filter(Boolean).join(", ")}</span>
                <a href={`mailto:${p.email}`} className="inline-flex items-center gap-1.5 hover:text-indigo-700"><Mail className="h-4 w-4 text-gray-400" />{p.email}</a>
                {p.phone && <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1.5 hover:text-indigo-700"><Phone className="h-4 w-4 text-gray-400" />{p.phone}</a>}
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-gray-400" />Joined {formatDate(p.createdAt)}</span>
              </div>
            </div>
          </div>
          {actions}
        </div>
        {canUpdate && needsDocToApprove && canApprove && (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Approval needs at least one verified KYC document. <button type="button" className="font-semibold underline" onClick={() => setTab("kyc")}>Review documents</button></p>
        )}
      </PageCard>

      {msg && <Alert variant="error" message={msg} onClose={() => setMsg(null)} />}
      {p.rejectionReason && (p.status === "REJECTED" || p.status === "SUSPENDED") && (
        <Alert variant="warning" title={p.status === "REJECTED" ? "Application rejected" : "Agency suspended"} message={p.rejectionReason} />
      )}

      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <PageCard>
              <CardTitle title="Business details" />
              <dl className="grid gap-5 sm:grid-cols-2">
                <Detail icon={Hash} label="Tax / registration no.">{p.taxOrRegNumber}</Detail>
                <Detail icon={Globe} label="Website">{p.website && <a href={/^https?:\/\//.test(p.website) ? p.website : `https://${p.website}`} target="_blank" rel="noreferrer" className="text-indigo-700 hover:underline">{p.website}</a>}</Detail>
                <Detail icon={Mail} label="Agency email"><a href={`mailto:${p.email}`} className="hover:text-indigo-700">{p.email}</a></Detail>
                <Detail icon={Phone} label="Phone">{p.phone}</Detail>
                <Detail icon={MapPin} label="Address">{[p.address, p.city, p.country].filter(Boolean).join(", ")}</Detail>
                <Detail icon={ShieldCheck} label="KYC verified">{p.kycVerifiedAt && formatDate(p.kycVerifiedAt)}</Detail>
              </dl>
            </PageCard>
            <PartnerContactsCard partnerId={p.id} contacts={p.contacts ?? []} canEdit={canUpdate} />
          </div>

          <div className="space-y-6">
            <PageCard>
              <CardTitle title="Onboarding" />
              <ol className="space-y-3">
                <Step done title="Account created" detail={formatDate(p.createdAt)} />
                <Step done={p.kycDocuments.length > 0} title="KYC documents uploaded" detail={p.kycDocuments.length ? `${p.kycDocuments.length} on file${pendingDocs ? `, ${pendingDocs} awaiting review` : ""}` : "None yet"} />
                <Step done={!!p.kycVerifiedAt || verifiedDocs > 0} title="KYC verified" detail={p.kycVerifiedAt ? formatDate(p.kycVerifiedAt) : `${verifiedDocs} document${verifiedDocs === 1 ? "" : "s"} verified`} />
                <Step done={p.status === "ACTIVE"} title="Active" detail={p.status === "ACTIVE" ? "Can book through the portal" : "Not booking yet"} />
              </ol>
              {pendingDocs > 0 && <Button variant="outline" size="sm" className="mt-4 w-full" onClick={() => setTab("kyc")}>Review {pendingDocs} pending document{pendingDocs === 1 ? "" : "s"}</Button>}
            </PageCard>

            <PageCard>
              <CardTitle title="Account" />
              <dl className="divide-y divide-gray-100">
                <Stat label="Currency" value={p.currency} />
                <Stat label="Credit limit" value={Number(p.wallet.creditLimit) > 0 ? formatMoney(p.wallet.creditLimit, p.currency) : "Wallet only"} />
                <Stat label="Wallet balance" value={formatMoney(p.wallet.walletBalance, p.currency)} />
                <Stat label="Portal users" value={`${p.users.filter((u) => u.isActive).length} active`} hint={p.users.length !== p.users.filter((u) => u.isActive).length ? `${p.users.length} total` : undefined} />
              </dl>
              {showFinance && <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => setTab("finance")}>View wallet &amp; ledger</Button>}
            </PageCard>
          </div>
        </div>
      )}

      {tab === "kyc" && (
        <PageCard>
          <CardTitle title="KYC documents" description={`${verifiedDocs} of ${p.kycDocuments.length} verified. Documents uploaded here are visible to the agency's admin.`} />
          {p.kycDocuments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 py-10 text-center">
              <FileText className="mx-auto h-8 w-8 text-gray-300" />
              <p className="mt-2 text-sm font-medium text-gray-700">No documents yet</p>
              <p className="text-xs text-gray-500">The agency uploads these from their portal, or you can add them below.</p>
            </div>
          ) : (
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
              {p.kycDocuments.map((d) => {
                const st = docState(d);
                return (
                  <li key={d.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 gap-3">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-500"><FileText className="h-5 w-5" /></span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold text-gray-900">{docTypeLabel(d.docType)}</p><Badge label={st.label} variant={st.variant} size="sm" /></div>
                        <p className="truncate text-xs text-gray-500">{d.fileName ?? "document"} · uploaded {formatDate(d.createdAt)}{d.verifiedAt ? ` · verified ${formatDate(d.verifiedAt)}` : ""}</p>
                        {d.notes && <p className="mt-1 rounded-md bg-red-50 px-2 py-1 text-xs text-red-700">Note: {d.notes}</p>}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button variant="ghost" size="sm" onClick={() => openKycFile(`/admin/b2b/partners/${p.id}/kyc-documents/${d.id}/file`).catch(fail)}><Eye className="mr-1 h-4 w-4" />View</Button>
                      {canUpdate && <Button variant="ghost" size="sm" onClick={() => setEditDoc(d)}><Pencil className="mr-1 h-4 w-4" />Edit</Button>}
                      {canUpdate && (d.isVerified || !d.notes) && <Button variant="outline" size="sm" onClick={() => setDialog({ kind: "reject-doc", doc: d })}>Reject</Button>}
                      {canUpdate && !d.isVerified && <Button size="sm" isLoading={review.isPending && review.variables?.documentId === d.id} onClick={() => verifyDoc(d)}>Verify</Button>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {canUpdate && <KycUploadForm partnerId={p.id} />}
        </PageCard>
      )}

      {tab === "users" && (
        <PageCard padding="sm" className="p-0">
          <div className="px-6 pt-6"><CardTitle title="Portal users" description="People at this agency who can sign in to the partner portal. The agency's admins invite and manage them." /></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-y border-gray-100 bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                <tr><th className="px-6 py-2.5">User</th><th className="px-4 py-2.5">Role</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5">Last sign-in</th>{canUpdate && <th className="px-6 py-2.5 text-right">Access</th>}</tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {p.users.map((u) => {
                  const name = [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email;
                  return (
                    <tr key={u.id} className={cn(!u.isActive && "bg-gray-50/60")}>
                      <td className="px-6 py-3"><div className="flex items-center gap-3"><Avatar name={name} size="sm" /><div className="min-w-0"><p className="truncate font-medium text-gray-900">{name}</p><p className="truncate text-xs text-gray-500">{u.email}</p></div></div></td>
                      <td className="px-4 py-3"><RoleBadge role={u.b2bRole} /></td>
                      <td className="px-4 py-3"><Badge label={u.isActive ? "Active" : "Disabled"} variant={u.isActive ? "green" : "gray"} size="sm" /></td>
                      <td className="px-4 py-3 text-gray-600">{u.lastLoginAt ? <span title={formatDate(u.lastLoginAt)}>{timeAgo(u.lastLoginAt)}</span> : <span className="text-gray-400">Never</span>}</td>
                      {canUpdate && <td className="px-6 py-3 text-right">{u.isActive && <Button variant="ghost" size="sm" isLoading={issueReset.isPending && issueReset.variables?.userId === u.id} onClick={() => resetFor(u.id)}><KeyRound className="mr-1 h-4 w-4" />Reset password</Button>}</td>}
                    </tr>
                  );
                })}
                {p.users.length === 0 && <tr><td colSpan={5} className="px-6 py-10 text-center text-sm text-gray-500">No portal users.</td></tr>}
              </tbody>
            </table>
          </div>
        </PageCard>
      )}

      {tab === "pricing" && <PartnerPackagePrices partnerId={p.id} currency={p.currency} />}
      {tab === "finance" && showFinance && <PartnerFinancePanel partnerId={p.id} />}

      {editDoc && <KycEditDialog key={editDoc.id} partnerId={p.id} doc={editDoc} onClose={() => setEditDoc(null)} />}

      {resetLink && (
        <Modal isOpen onClose={() => setResetLink(null)} title="Password reset link" size="md" footer={<div className="flex justify-end"><Button onClick={() => setResetLink(null)}>Done</Button></div>}>
          <div className="space-y-4 text-sm">
            <p className="text-gray-700">A one-time link for <strong>{resetLink.email}</strong> was created and emailed to them (when outgoing mail is configured).</p>
            <CopyField value={resetLink.setupLink} label="Reset link" />
            <p className="text-xs text-gray-500">Valid for 24 hours and shown only now. If the email doesn't arrive, send the link over a channel you trust.</p>
          </div>
        </Modal>
      )}

      <Modal
        isOpen={!!dialog}
        onClose={closeDialog}
        title={copy?.title ?? ""}
        size="sm"
        footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={closeDialog}>Cancel</Button><Button variant="danger" isLoading={decide.isPending || review.isPending} disabled={reasonRequired && reason.trim().length < 3} onClick={confirmDialog}>{copy?.cta}</Button></div>}
      >
        <div className="space-y-3">
          {dialog?.kind === "reject-doc" && <p className="text-sm font-medium text-gray-900">{docTypeLabel(dialog.doc.docType)} <span className="font-normal text-gray-500">· {dialog.doc.fileName}</span></p>}
          <p className="text-sm text-gray-600">{copy?.body}</p>
          <Textarea label={copy?.label} required={reasonRequired} value={reason} onChange={(e) => setReason(e.target.value)} rows={4} hint={reasonRequired ? "At least 3 characters." : undefined} autoFocus />
        </div>
      </Modal>
    </div>
  );
}
