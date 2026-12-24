import type { AnyB2BBooking, B2BUserRole, BookingStatus, CurrencyAmount, LedgerEntryType, PaymentStatus, ProofStatus } from "@/types/b2b";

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

// ── Money ──

/** Very old bookings carry no currency; everything before multi-currency settlement was USD. */
export const bookingCurrency = (b: { currency?: string | null }): string => b.currency ?? "USD";

/** Totals per currency side by side ("NPR 1,000.00 · $20.00"); currencies are never added together. */
export const formatTotals = (totals: CurrencyAmount[], empty = "0.00"): string =>
  totals.length ? totals.map((t) => formatMoney(t.amount, t.currency)).join(" · ") : empty;

/** Money is compared in whole cents, so 0.1 + 0.2 style errors can never allow or block a payment. */
export const toCents = (v: string | number | null | undefined): number => Math.round(Number(v ?? 0) * 100);
export const fromCents = (c: number): string => (c / 100).toFixed(2);

/** A typed amount the API will accept (up to 2 decimals), or null. */
export const parseAmount = (v: string): number | null => (/^\d{1,10}(\.\d{1,2})?$/.test(v.trim()) ? Number(v) : null);

// ── Dates ──

/** Calendar dates (travel dates) are stored as UTC midnight; reading them in the viewer's zone could shift the day. */
export const formatDay = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
export const formatDateTime = (iso: string): string =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const DAY_MS = 86_400_000;
export const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
export const daysAgo = (n: number): string => isoDay(new Date(Date.now() - n * DAY_MS));
/** Whole days from today to a travel date; negative once the trip has started. */
export const daysUntil = (iso: string): number => Math.round((Date.parse(iso.slice(0, 10)) - Date.parse(isoDay(new Date()))) / DAY_MS);
export const travelCountdown = (iso: string): string => {
  const n = daysUntil(iso);
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n > 1 ? `In ${n} days` : n === -1 ? "Started yesterday" : `Started ${-n} days ago`;
};

export const MAX_PERIOD_DAYS = 366;
/** Why a report period can't be used, or null when it is fine. */
export function periodProblem(from: string, to: string): string | null {
  if (!from || !to) return "Choose a start and an end date.";
  if (from > to) return "The start date must be on or before the end date.";
  if ((Date.parse(to) - Date.parse(from)) / DAY_MS >= MAX_PERIOD_DAYS) return `Choose a period of at most ${MAX_PERIOD_DAYS} days.`;
  return null;
}

// ── Bookings ──

export const bookingRef = (b: AnyB2BBooking): string => (b.kind === "BOOKING" ? b.reference : `CUSTOM-${b.id.slice(-6).toUpperCase()}`);

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  PENDING_APPROVAL: "Pending approval", CHANGES_REQUESTED: "Changes requested", CONFIRMED: "Confirmed",
  AMENDMENT_REQUESTED: "Amendment requested", COMPLETED: "Completed", CANCELLED: "Cancelled",
};
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  UNPAID: "Unpaid", PARTIALLY_PAID: "Partly paid", PAID: "Paid", PARTIALLY_REFUNDED: "Partly refunded", REFUNDED: "Refunded",
};
export const PROOF_STATUS_LABEL: Record<ProofStatus, string> = { PENDING: "To verify", APPROVED: "Verified", REJECTED: "Rejected" };

/** The value when it is one of the allowed options, else undefined. For values read from the URL. */
export const oneOf = <T extends string>(value: string | null | undefined, options: readonly T[]): T | undefined => options.find((o) => o === value);
