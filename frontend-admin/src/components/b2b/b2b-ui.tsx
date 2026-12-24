import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/utils";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Pill, type PillTone } from "@/components/b2b/admin-kit";
import { agencyInitials } from "@/components/b2b/b2b-helpers";
import type { B2BPartnerStatus, B2BUserRole, BookingStatus, PaymentStatus } from "@/types/b2b";

const STATUS: Record<B2BPartnerStatus, { label: string; tone: PillTone }> = {
  ACTIVE: { label: "Active", tone: "emerald" },
  SUSPENDED: { label: "Suspended", tone: "amber" },
};

const ROLE: Record<B2BUserRole, { label: string; variant: BadgeVariant }> = {
  AGENCY_ADMIN: { label: "Agency Admin", variant: "purple" },
  BOOKING_AGENT: { label: "Booking Agent", variant: "blue" },
  FINANCE_MANAGER: { label: "Finance Manager", variant: "teal" },
  SALES_MARKETING: { label: "Sales & Marketing", variant: "orange" },
  TOUR_OPERATOR: { label: "Tour Operator", variant: "gray" },
};

/** Emerald = active, amber = suspended (red is reserved for destructive actions and errors). */
export function PartnerStatusBadge({ status }: { status: B2BPartnerStatus }) {
  const s = STATUS[status];
  return <Pill tone={s.tone}>{s.label}</Pill>;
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

const MARK_SIZES = { sm: "h-8 w-8 text-[11px] rounded-lg", md: "h-10 w-10 text-xs rounded-lg", lg: "h-14 w-14 text-base rounded-xl" } as const;
const MARK_TONES = [
  "bg-slate-100 text-slate-700 ring-slate-200",
  "bg-sky-50 text-sky-700 ring-sky-100",
  "bg-emerald-50 text-emerald-700 ring-emerald-100",
  "bg-violet-50 text-violet-700 ring-violet-100",
  "bg-amber-50 text-amber-800 ring-amber-100",
  "bg-rose-50 text-rose-700 ring-rose-100",
];

/** Initials tile for an agency; the colour is stable per name. */
export function AgencyMark({ name, size = "md" }: { name: string; size?: keyof typeof MARK_SIZES }) {
  const tone = MARK_TONES[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % MARK_TONES.length];
  return <span aria-hidden className={cn("inline-flex shrink-0 select-none items-center justify-center font-semibold tracking-wide ring-1 ring-inset", MARK_SIZES[size], tone)}>{agencyInitials(name) || "?"}</span>;
}

/** Verified / total agency documents as a slim bar with a status line. */
export function KycProgress({ verified, total }: { verified: number; total: number }) {
  const pct = total ? Math.round((verified / total) * 100) : 0;
  const complete = total > 0 && verified === total;
  const text = total === 0 ? "No documents" : complete ? "All verified" : `${verified} of ${total} verified`;
  return (
    <div className="min-w-[112px]">
      <p className={cn("mb-1.5 text-xs font-medium tabular-nums", total === 0 ? "text-slate-400" : complete ? "text-emerald-700" : "text-slate-700")}>{text}</p>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={verified} aria-label="Documents verified">
        <div className={cn("h-full rounded-full transition-[width]", complete ? "bg-emerald-500" : "bg-amber-400")} style={{ width: `${pct}%` }} />
      </div>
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
    <div className="flex items-stretch overflow-hidden rounded-lg border border-gray-300 bg-gray-50 focus-within:ring-2 focus-within:ring-slate-900/15">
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
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}
