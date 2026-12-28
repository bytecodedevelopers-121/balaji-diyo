"use client";

import { Coins, ReceiptText } from "lucide-react";
import { portal, useQuery } from "../lib/api";
import { formatMoney, formatTotals } from "../lib/format";
import { Alert, StatCard } from "./ui";
import type { DuesSummary } from "../types";

/** What the agency still owes. One component so Dashboard, Payments and Profile show the same figures the same way. */
export function DueStats({ refreshKey = 0 }: { refreshKey?: number }) {
  const { data: d, error } = useQuery<DuesSummary>(`dues:${refreshKey}`, () => portal.get("dues"), { refetchMs: 60_000 });
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!d) return <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-neutral-100" />;
  const due = Number(d.amountDue) > 0;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <StatCard label="Amount due" tone={due ? "amber" : "slate"} icon={ReceiptText} value={formatMoney(d.amountDue, d.currency)}
        note={due ? `On ${d.dueBookings} booking${d.dueBookings === 1 ? "" : "s"}` : "Nothing owed"} />
      {d.otherDues.length > 0 && <StatCard label="Due in other currencies" tone="amber" icon={Coins} value={formatTotals(d.otherDues)} />}
    </div>
  );
}
