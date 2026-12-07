"use client";

import { useState } from "react";
import { errorMessage, portal, useAction, useQuery } from "../lib/api";
import { docTypeLabel, formatDate, formatDateTime, formatMoney } from "../lib/format";
import { PartnerStatusBadge, RoleBadge } from "./badges";
import { KycFilePicker, newKycRow, validateKycRows, type KycRow } from "./KycFilePicker";
import Link from "next/link";
import { AlertTriangle, Building2, CreditCard, Gauge, Hourglass, Wallet } from "lucide-react";
import { Alert, Badge, Btn, Card, Centered, EntityHeader, Meter, Panel, Spinner, StatCard } from "./ui";
import { BarsChart } from "./charts";
import { useIsPartnerAdmin } from "./session";
import type { MyPartner, PaymentsDue } from "../types";

function StatusBanner({ p }: { p: MyPartner }) {
  switch (p.status) {
    case "PENDING_KYC": return <Alert variant="info" title="Application under review">Our team is reviewing your KYC documents. You&apos;ll get full access once your agency is approved. You can add more documents below.</Alert>;
    case "REJECTED": return <Alert variant="error" title="Application rejected">{p.rejectionReason ?? "No reason was given."} Upload corrected documents below to resubmit for review.</Alert>;
    case "SUSPENDED": return <Alert variant="warning" title="Account suspended">{p.rejectionReason ?? "Your agency account is suspended."} Please contact us to restore access.</Alert>;
    default: return <Alert variant="success" title="Account active">Welcome, {p.tradeName ?? p.legalName}. Your {p.tier.name} tier is active.</Alert>;
  }
}

/** Sum amounts due per pay-by day, in date order, for the dues chart. */
function dueChart(rows: PaymentsDue["upcoming"]) {
  const byDay = new Map<string, number>();
  for (const d of rows) if (d.dueAt) byDay.set(d.dueAt.slice(0, 10), (byDay.get(d.dueAt.slice(0, 10)) ?? 0) + Number(d.amountDue));
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, amount]) => ({ day: formatDate(day), amount }));
}

export function PartnerDashboard() {
  const isAdmin = useIsPartnerAdmin();
  const { data: p, error, loading, reload } = useQuery<MyPartner>("partner-me", () => portal.get<MyPartner>("partner/me"));
  const dues = useQuery<PaymentsDue>(p?.status === "ACTIVE" ? "payments-due" : null, () => portal.get("payments/due"), { refetchMs: 60_000 });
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
      <EntityHeader
        title={p.tradeName ?? p.legalName}
        icon={Building2}
        pills={<><PartnerStatusBadge status={p.status} /><Badge label={`${p.tier.name} tier`} color="indigo" /><RoleBadge role={p.myRole} /></>}
        meta={<span className="font-mono">{p.partnerCode}</span>}
        meters={p.status === "ACTIVE" && Number(w.creditLimit) > 0 ? <Meter label="Credit used" tone={Number(w.creditUsed) / Number(w.creditLimit) > 0.8 ? "red" : "blue"} value={Number(w.creditUsed)} max={Number(w.creditLimit)} display={`${Math.round((Number(w.creditUsed) / Number(w.creditLimit)) * 100)}%`} /> : undefined}
      />
      <StatusBanner p={p} />

      <Card>
        {p.status === "ACTIVE" ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Wallet balance" tone="blue" icon={Wallet} value={formatMoney(w.walletBalance, w.currency)} />
            <StatCard label="Credit available" tone="green" icon={CreditCard} value={formatMoney(w.creditAvailable, w.currency)} />
            <StatCard label="Credit used / limit" tone="amber" icon={Gauge} value={`${formatMoney(w.creditUsed, w.currency)} / ${formatMoney(w.creditLimit, w.currency)}`} />
          </div>
        ) : <p className="text-sm text-neutral-500">Wallet and credit details appear here once your agency is active.</p>}
      </Card>

      {p.status === "ACTIVE" && dues.data && (
        <Panel title="Payments due" description="Balances by pay-by date">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Outstanding" tone="amber" icon={Hourglass} value={formatMoney(dues.data.outstandingTotal, w.currency)} note={`${dues.data.bookingsOwing} booking${dues.data.bookingsOwing === 1 ? "" : "s"} with a balance`} />
            <StatCard label="Due in 7 days" tone="blue" icon={CreditCard} value={String(dues.data.dueWithin7Days)} />
            <StatCard label="Overdue" tone={dues.data.overdueCount > 0 ? "red" : "green"} icon={AlertTriangle} value={String(dues.data.overdueCount)} />
          </div>
          {dues.data.upcoming.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <div className="mb-4"><BarsChart xKey="day" height={180} format={(v) => formatMoney(String(v), w.currency)} series={[{ key: "amount", label: "Amount due", color: "#e21e26" }]} data={dueChart(dues.data.upcoming)} /></div>
              <table className="w-full text-left text-sm">
                <thead><tr className="text-xs uppercase tracking-wide text-neutral-500"><th className="py-1.5 pr-3">Booking</th><th className="pr-3">Trip</th><th className="pr-3">Pay by</th><th className="pr-3 text-right">Amount</th><th /></tr></thead>
                <tbody className="divide-y divide-neutral-100">
                  {dues.data.upcoming.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2 pr-3 font-mono text-xs">{d.reference}</td>
                      <td className="pr-3 text-neutral-700">{d.packageTitle ?? "—"} <span className="text-neutral-400">· {formatDate(d.startDate)}</span></td>
                      <td className={`pr-3 ${d.overdue ? "font-medium text-red-600" : ""}`}>{d.dueAt ? (d.status === "PENDING_PAYMENT" ? formatDateTime(d.dueAt) : formatDate(d.dueAt)) : "—"}{d.overdue ? " · overdue" : ""}</td>
                      <td className="pr-3 text-right font-medium">{formatMoney(d.amountDue, w.currency)}</td>
                      <td className="text-right"><Link href={`/b2b/bookings/${d.id}`} className="text-(--b2b-accent) hover:underline">Pay</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="mt-3 text-sm text-neutral-500">Nothing is owed — you&apos;re all paid up.</p>}
        </Panel>
      )}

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
