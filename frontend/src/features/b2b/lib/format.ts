export function formatMoney(amount: string | number, currency = "USD"): string {
  const n = Number(amount);
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n); } catch { return `${currency} ${n.toFixed(2)}`; }
}

export const formatDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

/** Older documents store codes like BUSINESS_REGISTRATION; anything else is the name staff typed. */
export const docTypeLabel = (value: string): string =>
  /^[A-Z0-9_]+$/.test(value) ? value.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : value;

export const ROLE_LABELS = { AGENCY_ADMIN: "Agency Admin", BOOKING_AGENT: "Booking Agent", FINANCE_MANAGER: "Finance Manager", SALES_MARKETING: "Sales & Marketing", TOUR_OPERATOR: "Tour Operator" } as const;

export const LEDGER_TYPE_LABEL = {
  WALLET_TOPUP: "Top-up", BOOKING_DEBIT: "Booking (wallet)", CREDIT_LINE_DRAW: "Booking (credit)", CREDIT_LINE_REPAYMENT: "Credit repayment",
  REFUND_CREDIT: "Refund", COMMISSION_CREDIT: "Commission", ADJUSTMENT: "Adjustment",
} as const;

export const PROOF_STATUS = { PENDING: { label: "Awaiting verification", color: "yellow" }, APPROVED: { label: "Verified", color: "green" }, REJECTED: { label: "Rejected", color: "red" } } as const;

export const formatDateTime = (iso: string): string =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const CURRENCY_ORDER = ["NPR", "INR", "USD"];
/** "NPR 12,000.00" — currency code always shown next to the amount. */
export const formatLabelledMoney = (amount: string | number, currency: string): string =>
  `${currency} ${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const sortPrices = <T extends { currency: string }>(prices: T[]): T[] =>
  [...prices].sort((a, b) => CURRENCY_ORDER.indexOf(a.currency) - CURRENCY_ORDER.indexOf(b.currency));
