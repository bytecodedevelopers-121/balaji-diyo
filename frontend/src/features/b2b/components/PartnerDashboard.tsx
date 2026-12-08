"use client";

import { portal, useQuery } from "../lib/api";
import { formatMoney } from "../lib/format";
import { PartnerStatusBadge, RoleBadge } from "./badges";
import Link from "next/link";
import { Building2, CreditCard, Gauge, Wallet } from "lucide-react";
import { Alert, Card, Centered, EntityHeader, Meter, Spinner, StatCard } from "./ui";
import type { MyPartner } from "../types";

function StatusBanner({ p }: { p: MyPartner }) {
  switch (p.status) {
    case "PENDING_KYC": return <Alert variant="info" title="Application under review">Our team is reviewing your KYC documents. You&apos;ll get full access once your agency is approved. You can add more documents in <Link href="/b2b/profile" className="font-medium underline">Profile</Link>.</Alert>;
    case "REJECTED": return <Alert variant="error" title="Application rejected">{p.rejectionReason ?? "No reason was given."} Upload corrected documents in <Link href="/b2b/profile" className="font-medium underline">Profile</Link> to resubmit for review.</Alert>;
    case "SUSPENDED": return <Alert variant="warning" title="Account suspended">{p.rejectionReason ?? "Your agency account is suspended."} Please contact us to restore access.</Alert>;
    default: return <Alert variant="success" title="Account active">Welcome, {p.tradeName ?? p.legalName}. Your agency account is active.</Alert>;
  }
}

export function PartnerDashboard() {
  const { data: p, error, loading } = useQuery<MyPartner>("partner-me", () => portal.get<MyPartner>("partner/me"));
  if (loading) return <Centered><Spinner /></Centered>;
  if (error || !p) return <Alert variant="error">{error ?? "Could not load your profile"}</Alert>;

  const w = p.wallet;

  return (
    <div className="space-y-6">
      <EntityHeader
        title={p.tradeName ?? p.legalName}
        icon={Building2}
        pills={<><PartnerStatusBadge status={p.status} /><RoleBadge role={p.myRole} /></>}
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
    </div>
  );
}
