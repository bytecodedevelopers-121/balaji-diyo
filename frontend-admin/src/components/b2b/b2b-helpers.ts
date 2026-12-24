import type { B2BUserRole, LedgerEntryType } from "@/types/b2b";

export const ROLE_LABELS: Record<B2BUserRole, string> = {
  AGENCY_ADMIN: "Agency Admin",
  BOOKING_AGENT: "Booking Agent",
  FINANCE_MANAGER: "Finance Manager",
  SALES_MARKETING: "Sales & Marketing",
  TOUR_OPERATOR: "Tour Operator",
};

export const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as B2BUserRole[]).map((value) => ({ value, label: ROLE_LABELS[value] }));

export function formatMoney(amount: string | number, currency: string): string {
  const n = Number(amount);
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

export const KYC_ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";
export const KYC_MAX_BYTES = 10 * 1024 * 1024;

/** Older documents store codes like BUSINESS_REGISTRATION; anything else is the name staff typed. */
export const docTypeLabel = (value: string): string =>
  /^[A-Z0-9_]+$/.test(value) ? value.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : value;

export const LEDGER_TYPE_LABEL: Record<LedgerEntryType, string> = {
  WALLET_TOPUP: "Top-up",
  BOOKING_DEBIT: "Booking",
  REFUND_CREDIT: "Refund",
  COMMISSION_CREDIT: "Commission",
  ADJUSTMENT: "Adjustment",
};

/**
 * Two-letter initials for an agency name. Parenthetical notes such as "(demo)" and anything that
 * isn't a letter are dropped first, then the first letter of each of the first two words is used:
 * "Himalaya Travels Pvt. Ltd. (demo)" → "HT", "Everest New Agency (demo)" → "EN". A single word
 * gives its first two letters ("Acme" → "AC").
 */
export function agencyInitials(name: string): string {
  const words = name
    .replace(/\([^)]*\)?/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}]/gu, ""))
    .filter(Boolean);
  if (words.length === 0) return "";
  const initials = words.length === 1 ? [...words[0]].slice(0, 2).join("") : [...words[0]][0] + [...words[1]][0];
  return initials.toLocaleUpperCase();
}
