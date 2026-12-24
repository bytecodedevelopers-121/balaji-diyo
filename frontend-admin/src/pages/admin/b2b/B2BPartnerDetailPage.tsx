import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Ban, CalendarDays, CheckCircle2, Circle, Eye, FileText, Globe, Hash, KeyRound, Mail, MapPin, Pencil, Phone, RotateCcw } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Textarea } from "@/components/ui/Textarea";
import { PageModal as Modal } from "@/components/ui/PageModal";
import { AuditLogPanel } from "@/components/b2b/AuditLogPanel";
import { BookingsWorkspace } from "@/components/b2b/BookingsWorkspace";
import { PartnerDueTab } from "@/components/b2b/PartnerDueTab";
import { PartnerMoneyStrip } from "@/components/b2b/PartnerMoneyStrip";
import { PartnerAttention, PartnerRecentActivity } from "@/components/b2b/PartnerOverviewCards";
import { PartnerWalletTab } from "@/components/b2b/PartnerWalletTab";
import { PaymentProofsPanel } from "@/components/b2b/PaymentProofsPanel";
import { StatementPanel } from "@/components/b2b/StatementPanel";
import { PartnerContactsCard } from "@/components/b2b/PartnerContactsCard";
import { PartnerPackagePrices } from "@/components/b2b/PartnerPackagePrices";
import { KycEditDialog, KycUploadForm } from "@/components/b2b/PartnerKycTools";
import { PartnerCurrencyDialog } from "@/components/b2b/PartnerCurrencyDialog";
import { PartnerDetailsDialog, PartnerUserDialog } from "@/components/b2b/PartnerEditDialogs";
import { AdminButton, AdminCanvas, AdminCard, Pill, SectionTitle, UnderlineTabs, type PillTone, type UnderlineTab } from "@/components/b2b/admin-kit";
import { TH_CLASS } from "@/components/b2b/admin-kit-styles";
import { AgencyMark, CopyField, PartnerStatusBadge } from "@/components/b2b/b2b-ui";
import { ROLE_LABELS, docTypeLabel } from "@/components/b2b/b2b-helpers";
import { useAdminPartner, useIssuePasswordReset, usePartnerDecision, useReviewKycDocument } from "@/hooks/queries/useB2B";
import { usePermission } from "@/hooks/usePermission";
import { openKycFile } from "@/services/b2b.service";
import { getDetailedErrorMessage, getErrorMessage } from "@/lib/apiError";
import { formatDate, timeAgo } from "@/lib/formatDate";
import { toast } from "@/lib/toast";
import { cn } from "@/utils";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import type { AdminPartnerDetail, KycDocument, TeamUser } from "@/types/b2b";

type Dialog = { kind: "reject-doc"; doc: KycDocument } | { kind: "suspend" } | { kind: "reactivate" } | null;
type TabKey = "overview" | "bookings" | "due" | "finance" | "payments" | "statement" | "pricing" | "kyc" | "users" | "activity";

const DIALOG_COPY = {
  "reject-doc": { title: "Reject document", body: "The agency sees this note and can upload a replacement.", label: "Reason", cta: "Reject document", tone: "danger" },
  suspend: { title: "Suspend agency", body: "Their users can no longer sign in or book until the agency is reactivated. Existing bookings are not affected.", label: "Reason (optional, shown to the agency)", cta: "Suspend agency", tone: "danger" },
  reactivate: { title: "Reactivate agency", body: "Their users can sign in and book through the partner portal again. The suspension reason is cleared.", label: null, cta: "Reactivate agency", tone: "primary" },
} as const;

// ── Small presentational pieces ─────────────────────────────────────────────

function Detail({ icon: Icon, label, children }: { icon: ComponentType<{ className?: string }>; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 text-slate-400"><Icon className="h-4 w-4" /></span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-slate-500">{label}</dt>
        <dd className="mt-0.5 break-words text-sm text-slate-900">{children || <span className="text-slate-400">Not provided</span>}</dd>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="text-right text-sm font-medium tabular-nums text-slate-900">{value}{hint && <span className="block text-[11px] font-normal text-slate-400">{hint}</span>}</dd>
    </div>
  );
}

function Step({ done, title, detail }: { done: boolean; title: string; detail?: string }) {
  return (
    <li className="flex gap-3">
      {done ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" /> : <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-300" />}
      <div><p className={cn("text-sm font-medium", done ? "text-slate-900" : "text-slate-500")}>{title}</p>{detail && <p className="text-xs tabular-nums text-slate-500">{detail}</p>}</div>
    </li>
  );
}

function Breadcrumb({ code }: { code?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm">
      <Link to={PATHS.B2B_PARTNERS} className="inline-flex items-center gap-1.5 font-medium text-slate-500 transition-colors hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" />B2B Partners
      </Link>
      {code && <><span aria-hidden className="text-slate-300">/</span><span aria-current="page" className="font-mono text-xs text-slate-700">{code}</span></>}
    </nav>
  );
}

function DetailSkeleton() {
  const bar = "animate-pulse rounded bg-slate-200/70";
  return (
    <AdminCanvas>
      <div className="space-y-6" aria-busy>
        <div className={cn(bar, "h-4 w-48")} />
        <AdminCard className="p-6"><div className="flex items-center gap-4"><div className={cn(bar, "h-14 w-14 rounded-xl")} /><div className="flex-1 space-y-2"><div className={cn(bar, "h-6 w-1/3")} /><div className={cn(bar, "h-4 w-1/2")} /></div></div></AdminCard>
        <div className="flex gap-6 border-b border-slate-200 pb-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className={cn(bar, "h-4 w-20")} />)}</div>
        <div className="grid gap-6 lg:grid-cols-3"><div className={cn(bar, "h-64 rounded-xl lg:col-span-2")} /><div className={cn(bar, "h-64 rounded-xl")} /></div>
      </div>
    </AdminCanvas>
  );
}

function docState(d: KycDocument): { label: string; tone: PillTone } {
  if (d.isVerified) return { label: "Verified", tone: "emerald" };
  if (d.notes) return { label: "Rejected", tone: "red" };
  return { label: "Awaiting review", tone: "amber" };
}

// ── Page ────────────────────────────────────────────────────────────────────

export default function B2BPartnerDetailPage() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const canUpdate = usePermission("update:b2b_partner");
  const canSeeBookings = usePermission("read:b2b_booking");
  const canSeeFinance = usePermission("read:b2b_finance");
  const canSeeActivity = usePermission("read:activity-log");
  const { data, isLoading, isError, error } = useAdminPartner(id);
  const review = useReviewKycDocument(id);
  const decide = usePartnerDecision(id);
  const issueReset = useIssuePasswordReset();

  const [dialog, setDialog] = useState<Dialog>(null);
  const [editCurrency, setEditCurrency] = useState(false);
  const [editDetails, setEditDetails] = useState(false);
  const [editUser, setEditUser] = useState<TeamUser | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [editDoc, setEditDoc] = useState<KycDocument | null>(null);
  const [resetLink, setResetLink] = useState<{ setupLink: string; email: string } | null>(null);

  const p: AdminPartnerDetail | undefined = data?.data;
  useEffect(() => { if (p) document.title = `${p.legalName} | B2B Partners | ${COMPANY_INFO.name} Admin`; }, [p]);

  if (isLoading) return <DetailSkeleton />;
  if (isError || !p) return (
    <AdminCanvas>
      <div className="space-y-4">
        <Breadcrumb />
        <Alert variant="error" title="Could not load this agency" message={getErrorMessage(error)} />
      </div>
    </AdminCanvas>
  );

  // "finance" keeps its name in the URL: links to an agency's wallet already use it.
  const tabs: UnderlineTab<TabKey>[] = [
    { value: "overview", label: "Overview" },
    ...(canSeeBookings ? [{ value: "bookings" as const, label: "Bookings" }] : []),
    ...(canSeeFinance ? [
      { value: "due" as const, label: "Amount due" },
      { value: "finance" as const, label: "Wallet" },
      { value: "payments" as const, label: "Payments" },
      { value: "statement" as const, label: "Statement" },
    ] : []),
    { value: "pricing", label: "Pricing" },
    { value: "kyc", label: "Documents", count: p.kycDocuments.length },
    { value: "users", label: "Users", count: p.users.length },
    ...(canSeeActivity ? [{ value: "activity" as const, label: "Activity" }] : []),
  ];
  const rawTab = params.get("tab") as TabKey | null;
  const tab: TabKey = tabs.some((t) => t.value === rawTab) ? (rawTab as TabKey) : "overview";
  // Each tab has its own filters in the URL, so switching starts the new one clean.
  const setTab = (t: string) => setParams(t === "overview" ? {} : { tab: t }, { replace: true });

  const verifiedDocs = p.kycDocuments.filter((d) => d.isVerified).length;
  const pendingDocs = p.kycDocuments.filter((d) => !d.isVerified && !d.notes).length;
  const activeUsers = p.users.filter((u) => u.isActive).length;
  const fail = (e: unknown) => setMsg(getDetailedErrorMessage(e));
  const closeDialog = () => { setDialog(null); setReason(""); };

  const isSuspended = p.status === "SUSPENDED";
  const canReactivate = isSuspended;
  // An agency that was never KYC-verified needs a verified document before it can be activated.
  const needsDocToApprove = !p.kycVerifiedAt && verifiedDocs === 0;
  const reasonRequired = dialog?.kind === "reject-doc";
  const copy = dialog ? DIALOG_COPY[dialog.kind] : null;

  const verifyDoc = (d: KycDocument) => {
    setMsg(null);
    review.mutate({ documentId: d.id, action: "VERIFY" }, { onSuccess: () => toast.success(`${docTypeLabel(d.docType)} verified`), onError: fail });
  };
  const confirmDialog = () => {
    if (!dialog) return;
    setMsg(null);
    if (dialog.kind === "reject-doc") {
      review.mutate({ documentId: dialog.doc.id, action: "REJECT", notes: reason.trim() }, { onSuccess: () => { closeDialog(); toast.success("Document rejected"); }, onError: fail });
    } else if (dialog.kind === "reactivate") {
      decide.mutate({ status: "ACTIVE" }, { onSuccess: () => { closeDialog(); toast.success("Agency reactivated"); }, onError: (e) => { closeDialog(); fail(e); } });
    } else {
      decide.mutate(
        { status: "SUSPENDED", rejectionReason: reason.trim() || undefined },
        { onSuccess: () => { closeDialog(); toast.success("Agency suspended"); }, onError: fail },
      );
    }
  };
  const resetFor = (userId: string) => {
    setMsg(null);
    issueReset.mutate({ partnerId: id, userId }, { onSuccess: (r) => setResetLink({ setupLink: r.data.setupLink, email: r.data.email }), onError: fail });
  };

  const actions = canUpdate && (
    <div className="flex shrink-0 flex-wrap gap-2">
      {p.status === "ACTIVE" && (
        <AdminButton variant="danger-outline" isLoading={decide.isPending} onClick={() => setDialog({ kind: "suspend" })}>
          {!decide.isPending && <Ban className="h-4 w-4" />}Suspend
        </AdminButton>
      )}
      {canReactivate && (
        <span title={needsDocToApprove ? "Verify at least one document first" : undefined}>
          <AdminButton isLoading={decide.isPending} disabled={needsDocToApprove} onClick={() => setDialog({ kind: "reactivate" })}>
            {!decide.isPending && <RotateCcw className="h-4 w-4" />}Reactivate
          </AdminButton>
        </span>
      )}
    </div>
  );

  return (
    <AdminCanvas>
      <div className="space-y-6">
        <Breadcrumb code={p.partnerCode} />

        {/* Summary card — owns the page title */}
        <AdminCard className="p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 gap-4">
              <AgencyMark name={p.legalName} size="lg" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">{p.legalName}</h1>
                  <PartnerStatusBadge status={p.status} />
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-slate-500">
                  {p.tradeName && <><span>Trading as <span className="text-slate-700">{p.tradeName}</span></span><span aria-hidden className="text-slate-300">·</span></>}
                  <span className="font-mono text-xs text-slate-700">{p.partnerCode}</span>
                </p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-slate-600">
                  <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-slate-400" />{[p.city, p.country].filter(Boolean).join(", ")}</span>
                  <a href={`mailto:${p.email}`} className="inline-flex items-center gap-1.5 hover:text-slate-900 hover:underline"><Mail className="h-4 w-4 text-slate-400" />{p.email}</a>
                  {p.phone && <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1.5 tabular-nums hover:text-slate-900 hover:underline"><Phone className="h-4 w-4 text-slate-400" />{p.phone}</a>}
                  <span className="inline-flex items-center gap-1.5 tabular-nums"><CalendarDays className="h-4 w-4 text-slate-400" />Joined {formatDate(p.createdAt)}</span>
                </div>
              </div>
            </div>
            {actions}
          </div>
        </AdminCard>

        {msg && <Alert variant="error" message={msg} onClose={() => setMsg(null)} />}

        {/* Suspension banner */}
        {isSuspended && (
          <section aria-labelledby="suspended-heading" className="rounded-xl border border-l-4 border-amber-200/80 border-l-amber-500 bg-amber-50/60 px-4 py-3.5">
            <div className="flex gap-3">
              <AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                <h2 id="suspended-heading" className="font-semibold text-amber-950">Agency suspended</h2>
                <p className="text-amber-900/80">Users at this agency can't sign in or create bookings. Existing bookings are not affected.</p>
                <p className="text-amber-950">
                  <span className="font-medium">Reason:</span>{" "}
                  {p.rejectionReason ? <span className="break-words">{p.rejectionReason}</span> : <span className="text-amber-900/60">No reason recorded</span>}
                </p>
                {canUpdate && needsDocToApprove && (
                  <p className="text-[13px] text-amber-900/80">
                    Reactivating needs at least one verified document.{" "}
                    <button type="button" className="font-medium text-amber-950 underline underline-offset-2 hover:no-underline" onClick={() => setTab("kyc")}>Review documents</button>
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        <PartnerMoneyStrip partnerId={p.id} onOpen={setTab} />

        <div className="border-b border-slate-200">
          <UnderlineTabs label="Agency sections" tabs={tabs} value={tab} onChange={setTab} />
        </div>

        {tab === "overview" && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <PartnerAttention partnerId={p.id} pendingDocs={pendingDocs} onOpen={setTab} />
              <AdminCard className="p-6">
                <SectionTitle title="Business details" action={canUpdate ? <AdminButton variant="secondary" size="sm" onClick={() => setEditDetails(true)}><Pencil className="h-4 w-4" />Edit</AdminButton> : undefined} />
                <dl className="grid gap-5 sm:grid-cols-2">
                  <Detail icon={Hash} label="Tax / registration no.">{p.taxOrRegNumber && <span className="font-mono text-xs">{p.taxOrRegNumber}</span>}</Detail>
                  <Detail icon={Globe} label="Website">{p.website && <a href={/^https?:\/\//.test(p.website) ? p.website : `https://${p.website}`} target="_blank" rel="noreferrer" className="text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900">{p.website}</a>}</Detail>
                  <Detail icon={Mail} label="Agency email"><a href={`mailto:${p.email}`} className="hover:underline">{p.email}</a></Detail>
                  <Detail icon={Phone} label="Phone">{p.phone && <span className="tabular-nums">{p.phone}</span>}</Detail>
                  <Detail icon={MapPin} label="Address">{[p.address, p.city, p.country].filter(Boolean).join(", ")}</Detail>
                </dl>
              </AdminCard>
              <PartnerContactsCard partnerId={p.id} contacts={p.contacts ?? []} canEdit={canUpdate} />
              {canSeeActivity && <PartnerRecentActivity partnerId={p.id} onOpenAll={() => setTab("activity")} />}
            </div>

            <div className="space-y-6">
              <AdminCard className="p-6">
                <SectionTitle title="Onboarding" />
                <ol className="space-y-3">
                  <Step done title="Account created" detail={formatDate(p.createdAt)} />
                  <Step done={p.status === "ACTIVE"} title="Active" detail={p.status === "ACTIVE" ? "Can book through the portal" : "Not booking yet"} />
                </ol>
              </AdminCard>

              <AdminCard className="p-6">
                <SectionTitle title="Account" />
                <dl className="divide-y divide-slate-100">
                  <Stat label="Settlement currency" value={canUpdate ? <span className="inline-flex items-center gap-2">{p.currency}<button type="button" onClick={() => setEditCurrency(true)} className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline">Change</button></span> : p.currency} />
                  <Stat label="Portal users" value={`${activeUsers} active`} hint={p.users.length !== activeUsers ? `${p.users.length} total` : undefined} />
                </dl>
              </AdminCard>
            </div>
          </div>
        )}

        {tab === "kyc" && (
          <AdminCard className="p-6">
            <SectionTitle title="Documents" description={<><span className="tabular-nums">{verifiedDocs} of {p.kycDocuments.length}</span> verified. Documents uploaded here are visible to the agency's admin.</>} />
            {p.kycDocuments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center">
                <FileText className="mx-auto h-6 w-6 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">No documents yet</p>
                <p className="text-[13px] text-slate-500">The agency uploads these from their portal, or you can add them below.</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200/80">
                {p.kycDocuments.map((d) => {
                  const st = docState(d);
                  return (
                    <li key={d.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 gap-3">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 text-slate-500"><FileText className="h-4 w-4" /></span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-medium text-slate-900">{docTypeLabel(d.docType)}</p><Pill tone={st.tone}>{st.label}</Pill></div>
                          <p className="truncate text-xs tabular-nums text-slate-500">{d.fileName ?? "document"} · uploaded {formatDate(d.createdAt)}{d.verifiedAt ? ` · verified ${formatDate(d.verifiedAt)}` : ""}</p>
                          {d.notes && <p className="mt-1.5 rounded-md border border-red-100 bg-red-50/70 px-2 py-1 text-xs text-red-700"><span className="font-medium">Note:</span> {d.notes}</p>}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <AdminButton variant="ghost" size="sm" onClick={() => openKycFile(`/admin/b2b/partners/${p.id}/kyc-documents/${d.id}/file`).catch(fail)}><Eye className="h-4 w-4" />View</AdminButton>
                        {canUpdate && <AdminButton variant="ghost" size="sm" onClick={() => setEditDoc(d)}><Pencil className="h-4 w-4" />Edit</AdminButton>}
                        {canUpdate && (d.isVerified || !d.notes) && <AdminButton variant="danger-outline" size="sm" onClick={() => setDialog({ kind: "reject-doc", doc: d })}>Reject</AdminButton>}
                        {canUpdate && !d.isVerified && <AdminButton size="sm" isLoading={review.isPending && review.variables?.documentId === d.id} onClick={() => verifyDoc(d)}>Verify</AdminButton>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {canUpdate && <KycUploadForm partnerId={p.id} />}
          </AdminCard>
        )}

        {tab === "users" && (
          <AdminCard className="overflow-hidden">
            <div className="px-6 pt-6"><SectionTitle title="Portal users" description="People at this agency who can sign in to the partner portal. The agency's admins invite and manage them." /></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-y border-slate-200 bg-slate-50/80">
                  <tr>
                    <th scope="col" className={cn(TH_CLASS, "pl-6")}>User</th>
                    <th scope="col" className={TH_CLASS}>Role</th>
                    <th scope="col" className={TH_CLASS}>Status</th>
                    <th scope="col" className={TH_CLASS}>Last sign-in</th>
                    {canUpdate && <th scope="col" className={cn(TH_CLASS, "pr-6 text-right")}>Access</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {p.users.map((u) => {
                    const name = [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email;
                    return (
                      <tr key={u.id} className={cn("transition-colors hover:bg-slate-50/70", !u.isActive && "text-slate-500")}>
                        <td className="py-3 pl-6 pr-4"><div className="flex items-center gap-3"><Avatar name={name} size="sm" /><div className="min-w-0"><p className="truncate font-medium text-slate-900">{name}</p><p className="truncate text-xs text-slate-500">{u.email}</p></div></div></td>
                        <td className="px-4 py-3 text-[13px] text-slate-700">{u.b2bRole ? ROLE_LABELS[u.b2bRole] : <span className="text-slate-400">—</span>}</td>
                        <td className="px-4 py-3"><Pill tone={u.isActive ? "emerald" : "slate"}>{u.isActive ? "Active" : "Disabled"}</Pill></td>
                        <td className="px-4 py-3 tabular-nums text-slate-600">{u.lastLoginAt ? <span title={formatDate(u.lastLoginAt)}>{timeAgo(u.lastLoginAt)}</span> : <span className="text-slate-400">Never</span>}</td>
                        {canUpdate && <td className="py-3 pl-4 pr-6 text-right"><div className="inline-flex items-center gap-1"><AdminButton variant="ghost" size="sm" onClick={() => setEditUser(u)}><Pencil className="h-4 w-4" />Edit</AdminButton>{u.isActive && <AdminButton variant="ghost" size="sm" isLoading={issueReset.isPending && issueReset.variables?.userId === u.id} onClick={() => resetFor(u.id)}><KeyRound className="h-4 w-4" />Reset password</AdminButton>}</div></td>}
                      </tr>
                    );
                  })}
                  {p.users.length === 0 && <tr><td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-500">No portal users.</td></tr>}
                </tbody>
              </table>
            </div>
          </AdminCard>
        )}

        {tab === "pricing" && <PartnerPackagePrices partnerId={p.id} currency={p.currency} />}
        {tab === "bookings" && <BookingsWorkspace partnerId={p.id} />}
        {tab === "due" && <PartnerDueTab partnerId={p.id} />}
        {tab === "finance" && <PartnerWalletTab partner={p} />}
        {tab === "payments" && <PaymentProofsPanel partnerId={p.id} />}
        {tab === "statement" && <StatementPanel partner={p} />}
        {tab === "activity" && <AuditLogPanel partnerId={p.id} />}
      </div>

      {editDetails && <PartnerDetailsDialog partner={p} onClose={() => setEditDetails(false)} />}
      {editUser && <PartnerUserDialog partnerId={p.id} user={editUser} onClose={() => setEditUser(null)} />}
      {editCurrency && <PartnerCurrencyDialog partnerId={p.id} current={p.currency} onClose={() => setEditCurrency(false)} />}
      {editDoc && <KycEditDialog key={editDoc.id} partnerId={p.id} doc={editDoc} onClose={() => setEditDoc(null)} />}

      {resetLink && (
        <Modal isOpen onClose={() => setResetLink(null)} title="Password reset link" size="md" footer={<div className="flex justify-end"><AdminButton onClick={() => setResetLink(null)}>Done</AdminButton></div>}>
          <div className="space-y-4 text-sm">
            <p className="text-slate-700">A one-time link for <strong className="font-medium text-slate-900">{resetLink.email}</strong> was created and emailed to them (when outgoing mail is configured).</p>
            <CopyField value={resetLink.setupLink} label="Reset link" />
            <p className="text-xs text-slate-500">Valid for 24 hours and shown only now. If the email doesn't arrive, send the link over a channel you trust.</p>
          </div>
        </Modal>
      )}

      <Modal
        isOpen={!!dialog}
        onClose={closeDialog}
        title={copy?.title ?? ""}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <AdminButton variant="secondary" onClick={closeDialog} disabled={decide.isPending || review.isPending}>Cancel</AdminButton>
            <AdminButton
              variant={copy?.tone === "primary" ? "primary" : "danger"}
              isLoading={decide.isPending || review.isPending}
              disabled={reasonRequired && reason.trim().length < 3}
              onClick={confirmDialog}
            >
              {copy?.cta}
            </AdminButton>
          </div>
        }
      >
        <div className="space-y-3">
          {dialog?.kind === "reject-doc" && <p className="text-sm font-medium text-slate-900">{docTypeLabel(dialog.doc.docType)} <span className="font-normal text-slate-500">· {dialog.doc.fileName}</span></p>}
          {(dialog?.kind === "suspend" || dialog?.kind === "reactivate") && (
            <p className="text-sm font-medium text-slate-900">{p.legalName} <span className="font-mono text-xs font-normal text-slate-500">· {p.partnerCode}</span></p>
          )}
          <p className="text-sm text-slate-600">{copy?.body}</p>
          {copy?.label && (
            <Textarea label={copy.label} required={reasonRequired} value={reason} onChange={(e) => setReason(e.target.value)} rows={4} hint={reasonRequired ? "At least 3 characters." : undefined} autoFocus />
          )}
        </div>
      </Modal>
    </AdminCanvas>
  );
}
