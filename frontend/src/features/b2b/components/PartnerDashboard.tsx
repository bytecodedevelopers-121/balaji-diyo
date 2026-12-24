"use client";

import { portal, useQuery } from "../lib/api";
import { PartnerStatusBadge, RoleBadge } from "./badges";
import { Building2 } from "lucide-react";
import { Alert, Card, Centered, EntityHeader, Spinner } from "./ui";
import { WalletStats } from "./WalletStats";
import type { MyPartner } from "../types";

function StatusBanner({ p }: { p: MyPartner }) {
  switch (p.status) {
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
      />
      <StatusBanner p={p} />

      <Card>
        {p.status === "ACTIVE" ? (
          <WalletStats w={w} />
        ) : <p className="text-sm text-neutral-500">Wallet details appear here once your agency is active.</p>}
      </Card>
    </div>
  );
}
