import { Badge, type BadgeColor } from "./ui";
import { ROLE_LABELS } from "../lib/format";
import type { B2BPartnerStatus, B2BUserRole, BookingStatus, PaymentStatus } from "../types";

const PARTNER: Record<B2BPartnerStatus, [string, BadgeColor]> = { PENDING_KYC: ["Pending KYC", "yellow"], ACTIVE: ["Active", "green"], SUSPENDED: ["Suspended", "orange"], REJECTED: ["Rejected", "red"] };
const BOOKING: Record<BookingStatus, [string, BadgeColor]> = {
  PENDING_APPROVAL: ["Pending approval", "yellow"], CHANGES_REQUESTED: ["Changes requested", "orange"], CONFIRMED: ["Confirmed", "green"],
  AMENDMENT_REQUESTED: ["Amendment requested", "orange"], CANCELLED: ["Cancelled", "red"], COMPLETED: ["Completed", "blue"],
};

export const PartnerStatusBadge = ({ status }: { status: B2BPartnerStatus }) => <Badge label={PARTNER[status][0]} color={PARTNER[status][1]} />;
export const BookingStatusBadge = ({ status }: { status: BookingStatus }) => <Badge label={BOOKING[status][0]} color={BOOKING[status][1]} />;
export const RoleBadge = ({ role }: { role: B2BUserRole | null | undefined }) => <Badge label={role ? ROLE_LABELS[role] : "—"} color="purple" />;

const PAYMENT: Record<PaymentStatus, [string, BadgeColor]> = {
  UNPAID: ["Unpaid", "gray"], PARTIALLY_PAID: ["Partly paid", "orange"], PAID: ["Paid", "green"], PARTIALLY_REFUNDED: ["Partly refunded", "purple"], REFUNDED: ["Refunded", "purple"],
};
/** Money status, shown next to (never instead of) the booking status. */
export const PaymentStatusBadge = ({ status }: { status: PaymentStatus | null }) =>
  status ? <Badge label={PAYMENT[status][0]} color={PAYMENT[status][1]} /> : <span className="text-neutral-400">—</span>;
