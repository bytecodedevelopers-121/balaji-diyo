export function formatMoney(amount: string | number, currency = "USD"): string {
  const n = Number(amount);
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n); } catch { return `${currency} ${n.toFixed(2)}`; }
}

export const formatDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

export const docTypeLabel = (v: string): string => v.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export const ROLE_LABELS = { AGENCY_ADMIN: "Agency Admin", BOOKING_AGENT: "Booking Agent", FINANCE_MANAGER: "Finance Manager", SALES_MARKETING: "Sales & Marketing", TOUR_OPERATOR: "Tour Operator" } as const;

export const LEDGER_TYPE_LABEL = {
  WALLET_TOPUP: "Top-up", BOOKING_DEBIT: "Booking (wallet)", CREDIT_LINE_DRAW: "Booking (credit)", CREDIT_LINE_REPAYMENT: "Credit repayment",
  REFUND_CREDIT: "Refund", COMMISSION_CREDIT: "Commission", ADJUSTMENT: "Adjustment",
} as const;

export const PROOF_STATUS = { PENDING: { label: "Awaiting verification", color: "yellow" }, APPROVED: { label: "Verified", color: "green" }, REJECTED: { label: "Rejected", color: "red" } } as const;

export const formatDateTime = (iso: string): string =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
