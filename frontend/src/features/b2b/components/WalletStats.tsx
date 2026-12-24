"use client";

import { ReceiptText, Wallet } from "lucide-react";
import { formatMoney } from "../lib/format";
import { StatCard } from "./ui";

interface WalletFigures {
  currency: string;
  walletBalance: string;
  amountDue?: string;
  dueBookings?: number;
}

/** Wallet balance and what is still owed. One component so Dashboard, Wallet and Profile show the same values the same way. */
export function WalletStats({ w, className = "grid gap-3 sm:grid-cols-3" }: { w: WalletFigures; className?: string }) {
  const due = Number(w.amountDue ?? 0);
  return (
    <div className={className}>
      <StatCard label="Wallet balance" tone="blue" icon={Wallet} value={formatMoney(w.walletBalance, w.currency)} />
      <StatCard
        label="Amount due"
        tone={due > 0 ? "amber" : "slate"}
        icon={ReceiptText}
        value={formatMoney(w.amountDue ?? 0, w.currency)}
        note={due > 0 ? `On ${w.dueBookings ?? 0} booking${w.dueBookings === 1 ? "" : "s"}. Top-ups pay this off first.` : "Nothing owed"}
      />
    </div>
  );
}
