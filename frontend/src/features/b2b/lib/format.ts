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
  WALLET_TOPUP: "Top-up", BOOKING_DEBIT: "Booking",
  REFUND_CREDIT: "Refund", COMMISSION_CREDIT: "Commission", ADJUSTMENT: "Adjustment",
} as const;

export const PROOF_STATUS = { PENDING: { label: "Awaiting verification", color: "yellow" }, APPROVED: { label: "Verified", color: "green" }, REJECTED: { label: "Rejected", color: "red" } } as const;

export const formatDateTime = (iso: string): string =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Very old B2B rows carry no currency; everything before multi-currency settlement was USD. */
export const bookingCurrency = (b: { currency?: string | null }): string => b.currency ?? "USD";

/** "NPR 1,20,000.00 · USD 2,400.00" for cross-agency totals; "—"-free zero when there is nothing. */
export const formatTotals = (totals: { currency: string; amount: string | number }[]): string =>
  totals.length ? totals.map((t) => formatMoney(t.amount, t.currency)).join(" · ") : formatMoney(0);

const CURRENCY_ORDER = ["NPR", "INR", "USD"];
/** "NPR 12,000.00" — currency code always shown next to the amount. */
export const formatLabelledMoney = (amount: string | number, currency: string): string =>
  `${currency} ${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const sortPrices = <T extends { currency: string }>(prices: T[]): T[] =>
  [...prices].sort((a, b) => CURRENCY_ORDER.indexOf(a.currency) - CURRENCY_ORDER.indexOf(b.currency));

/** No price in the agency's own currency (or none at all): the package is "price on request" for this agency. */
/** Where an agency's price comes from, in the words the portal shows. */
export const priceSourceLabel = (r: { rateSource: string }): string =>
  r.rateSource === "AGENT_PRICE" ? "Your agency price"
    : r.rateSource === "PACKAGE_B2B_NET" ? "Agent net price"
    : "List price";

export const isPriceMissing = (r: { reasons: { code: string }[] }): boolean =>
  r.reasons.some((x) => x.code === "NO_PRICE_IN_CURRENCY" || x.code === "NO_AGENT_PRICE");

/** The USD to NPR / INR rate isn't available right now, so a converted price can't be booked yet. */
export const isRateUnavailable = (r: { reasons: { code: string }[] }): boolean => r.reasons.some((x) => x.code === "FX_UNAVAILABLE");

/** "USD 45.00 × 148.10" when the price was converted from your USD agency price, else null. */
export const conversionNote = (r: { agentUnitPriceUsd?: string | null; exchangeRate?: string | null }): string | null =>
  r.agentUnitPriceUsd && r.exchangeRate ? `${formatLabelledMoney(r.agentUnitPriceUsd, "USD")} × ${Number(r.exchangeRate).toFixed(2)}` : null;

/** Last calendar day a departure can be booked: cutoffAt is the instant booking closes, so show the day before it. */
export const formatBookBy = (cutoffAt: string): string => formatDate(new Date(new Date(cutoffAt).getTime() - 1).toISOString());
