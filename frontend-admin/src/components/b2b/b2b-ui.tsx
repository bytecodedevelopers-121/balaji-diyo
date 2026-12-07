import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import type { B2BPartnerStatus, B2BUserRole, BookingStatus, PaymentStatus } from "@/types/b2b";

const STATUS: Record<B2BPartnerStatus, { label: string; variant: BadgeVariant }> = {
  PENDING_KYC: { label: "Pending KYC", variant: "yellow" },
  ACTIVE: { label: "Active", variant: "green" },
  SUSPENDED: { label: "Suspended", variant: "orange" },
  REJECTED: { label: "Rejected", variant: "red" },
};

const ROLE: Record<B2BUserRole, { label: string; variant: BadgeVariant }> = {
  AGENCY_ADMIN: { label: "Agency Admin", variant: "purple" },
  BOOKING_AGENT: { label: "Booking Agent", variant: "blue" },
  FINANCE_MANAGER: { label: "Finance Manager", variant: "teal" },
  SALES_MARKETING: { label: "Sales & Marketing", variant: "orange" },
  TOUR_OPERATOR: { label: "Tour Operator", variant: "gray" },
};

export function PartnerStatusBadge({ status }: { status: B2BPartnerStatus }) {
  const s = STATUS[status];
  return <Badge label={s.label} variant={s.variant} />;
}

export function RoleBadge({ role }: { role: B2BUserRole | null }) {
  if (!role) return <Badge label="—" variant="gray" />;
  const r = ROLE[role];
  return <Badge label={r.label} variant={r.variant} />;
}

const BOOKING_STATUS: Record<BookingStatus, { label: string; variant: BadgeVariant }> = {
  DRAFT: { label: "Draft", variant: "gray" },
  HELD: { label: "Held", variant: "blue" },
  PENDING_APPROVAL: { label: "Pending approval", variant: "yellow" },
  CHANGES_REQUESTED: { label: "Changes requested", variant: "orange" },
  PENDING_PAYMENT: { label: "Awaiting advance", variant: "yellow" },
  CONFIRMED: { label: "Confirmed", variant: "green" },
  AMENDMENT_REQUESTED: { label: "Amendment requested", variant: "orange" },
  CANCELLED: { label: "Cancelled", variant: "red" },
  EXPIRED: { label: "Expired", variant: "gray" },
  COMPLETED: { label: "Completed", variant: "blue" },
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const s = BOOKING_STATUS[status];
  return <Badge label={s.label} variant={s.variant} />;
}

const PAYMENT_STATUS: Record<PaymentStatus, { label: string; variant: BadgeVariant }> = {
  UNPAID: { label: "Unpaid", variant: "gray" },
  PARTIALLY_PAID: { label: "Partly paid", variant: "orange" },
  PAID: { label: "Paid", variant: "green" },
  PARTIALLY_REFUNDED: { label: "Partly refunded", variant: "purple" },
  REFUNDED: { label: "Refunded", variant: "purple" },
};

/** Money status, kept apart from the booking status. `overdue` replaces an unpaid/part-paid label. */
export function PaymentStatusBadge({ status, overdue }: { status: PaymentStatus | null; overdue?: boolean }) {
  if (overdue) return <Badge label="Overdue" variant="red" />;
  if (!status) return <span className="text-gray-400">—</span>;
  const s = PAYMENT_STATUS[status];
  return <Badge label={s.label} variant={s.variant} />;
}
