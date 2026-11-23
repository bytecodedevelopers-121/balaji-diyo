import { Badge, type BadgeColor } from "./ui";
import { ROLE_LABELS } from "../lib/format";
import type { B2BPartnerStatus, B2BUserRole, BookingStatus } from "../types";

const PARTNER: Record<B2BPartnerStatus, [string, BadgeColor]> = { PENDING_KYC: ["Pending KYC", "yellow"], ACTIVE: ["Active", "green"], SUSPENDED: ["Suspended", "orange"], REJECTED: ["Rejected", "red"] };
const BOOKING: Record<BookingStatus, [string, BadgeColor]> = {
  DRAFT: ["Draft", "gray"], HELD: ["Held", "blue"], PENDING_APPROVAL: ["Pending approval", "yellow"], CONFIRMED: ["Confirmed", "green"],
  AMENDMENT_REQUESTED: ["Amendment requested", "orange"], CANCELLED: ["Cancelled", "red"], EXPIRED: ["Expired", "gray"],
};

export const PartnerStatusBadge = ({ status }: { status: B2BPartnerStatus }) => <Badge label={PARTNER[status][0]} color={PARTNER[status][1]} />;
export const BookingStatusBadge = ({ status }: { status: BookingStatus }) => <Badge label={BOOKING[status][0]} color={BOOKING[status][1]} />;
export const RoleBadge = ({ role }: { role: B2BUserRole | null | undefined }) => <Badge label={role ? ROLE_LABELS[role] : "—"} color="purple" />;
