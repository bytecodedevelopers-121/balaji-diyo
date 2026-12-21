import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/utils";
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
  PENDING_APPROVAL: { label: "Pending approval", variant: "yellow" },
  CHANGES_REQUESTED: { label: "Changes requested", variant: "orange" },
  CONFIRMED: { label: "Confirmed", variant: "green" },
  AMENDMENT_REQUESTED: { label: "Amendment requested", variant: "orange" },
  CANCELLED: { label: "Cancelled", variant: "red" },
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

/** Money status, kept apart from the booking status. */
export function PaymentStatusBadge({ status }: { status: PaymentStatus | null }) {
  if (!status) return <span className="text-gray-400">—</span>;
  const s = PAYMENT_STATUS[status];
  return <Badge label={s.label} variant={s.variant} />;
}

// ── Shared presentation pieces for the partner admin screens ─────────────────

const MARK_SIZES = { sm: "h-9 w-9 text-xs rounded-lg", md: "h-11 w-11 text-sm rounded-xl", lg: "h-16 w-16 text-xl rounded-2xl" } as const;
const MARK_TONES = ["bg-indigo-100 text-indigo-700", "bg-teal-100 text-teal-700", "bg-amber-100 text-amber-800", "bg-rose-100 text-rose-700", "bg-sky-100 text-sky-700", "bg-violet-100 text-violet-700"];

/** Initials tile for an agency; the colour is stable per name. */
export function AgencyMark({ name, size = "md" }: { name: string; size?: keyof typeof MARK_SIZES }) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : (words[0]?.[1] ?? ""))).toUpperCase();
  const tone = MARK_TONES[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % MARK_TONES.length];
  return <span aria-hidden className={cn("inline-flex shrink-0 items-center justify-center font-bold tracking-wide", MARK_SIZES[size], tone)}>{initials || "?"}</span>;
}

/** Verified / total KYC documents as a compact bar. */
export function KycProgress({ verified, total }: { verified: number; total: number }) {
  const pct = total ? Math.round((verified / total) * 100) : 0;
  return (
    <div className="min-w-[96px]">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className={cn("font-medium", total === 0 ? "text-gray-400" : verified === total ? "text-green-700" : "text-gray-700")}>{total === 0 ? "None" : `${verified}/${total} verified`}</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-gray-100"><div className={cn("h-1.5 rounded-full", verified === total && total > 0 ? "bg-green-500" : "bg-amber-400")} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

/** Read-only value with a copy button that confirms the copy. */
export function CopyField({ value, label, mono = true }: { value: string; label: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); });
  };
  return (
    <div className="flex items-stretch overflow-hidden rounded-lg border border-gray-300 bg-gray-50 focus-within:ring-2 focus-within:ring-indigo-500/30">
      <input readOnly aria-label={label} value={value} onFocus={(e) => e.currentTarget.select()} className={cn("min-w-0 flex-1 bg-transparent px-3 py-2 text-xs text-gray-800 outline-none", mono && "font-mono")} />
      <button type="button" onClick={copy} className={cn("inline-flex items-center gap-1.5 border-l border-gray-300 px-3 text-xs font-semibold transition-colors", copied ? "bg-green-50 text-green-700" : "bg-white text-gray-700 hover:bg-gray-100")}>
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/** Section heading used inside partner cards. */
export function CardTitle({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold text-gray-900">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-gray-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}
