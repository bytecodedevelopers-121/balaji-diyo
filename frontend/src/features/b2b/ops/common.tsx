"use client";

import { useState, type ReactNode } from "react";
import { staff, useQuery, type Page } from "../lib/api";
import { Alert, Select } from "../components/ui";
import { useCan } from "../components/session";
import type { AdminPartnerRow, LookupDeparture } from "../types";

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const daysAgo = (n: number) => isoDay(new Date(Date.now() - n * 86_400_000));
export const label = (v: string) => v.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
export const qkey = (name: string, params: object) => `${name}:${JSON.stringify(params)}`;

/** Renders children only when the signed-in staff user holds the permission. */
export function Needs({ perm, children }: { perm: string; children: ReactNode }) {
  return useCan(perm) ? <>{children}</> : <Alert variant="warning" title="No access">Your role doesn&apos;t include <code>{perm}</code>. Ask an administrator to update it.</Alert>;
}

/** Page number state that resets to 1 whenever a filter changes. */
export function usePage() {
  const [page, setPage] = useState(1);
  return { page, setPage, reset: () => setPage(1) };
}

interface PackageLite { id: string; title: string }

export function usePartnerOptions() {
  const { data } = useQuery<Page<AdminPartnerRow>>("ops-partners", () => staff.get<Page<AdminPartnerRow>>("partners", { perPage: 100, status: "ACTIVE" }));
  return (data?.items ?? []).map((p) => ({ value: p.id, label: `${p.legalName} (${p.partnerCode})` }));
}
export function usePackageOptions() {
  const { data } = useQuery<Page<PackageLite>>("ops-packages", () => staff.get<Page<PackageLite>>("lookup/packages", { perPage: 100 }));
  return (data?.items ?? []).map((p) => ({ value: p.id, label: p.title }));
}
export function useDepartures(packageId: string) {
  return useQuery<Page<LookupDeparture>>(packageId ? `ops-deps:${packageId}` : null, () => staff.get<Page<LookupDeparture>>("lookup/departures", { packageId, perPage: 100 }));
}

export function PartnerSelect(props: Omit<React.ComponentProps<typeof Select>, "options">) {
  return <Select placeholder="Select partner" options={usePartnerOptions()} {...props} />;
}
export function PackageSelect(props: Omit<React.ComponentProps<typeof Select>, "options">) {
  return <Select placeholder="Select package" options={usePackageOptions()} {...props} />;
}
