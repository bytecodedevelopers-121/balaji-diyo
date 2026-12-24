import { ChevronRight } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { AdminButton, AdminCard, SectionTitle } from "@/components/b2b/admin-kit";
import { formatDateTime } from "@/components/b2b/b2b-helpers";
import { useB2BAuditLog, usePartnerSummary } from "@/hooks/queries/useB2BOps";
import { getErrorMessage } from "@/lib/apiError";

type Target = "bookings" | "due" | "payments" | "kyc";
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** What staff should act on for this agency; hidden when there is nothing. */
export function PartnerAttention({ partnerId, pendingDocs, onOpen }: { partnerId: string; pendingDocs: number; onOpen: (tab: Target) => void }) {
  const { data: s } = usePartnerSummary(partnerId);
  const overdue = s?.finance ? s.finance.overdue.count + s.finance.overdue.other.reduce((t, o) => t + o.count, 0) : 0;
  const items: { text: string; tab: Target }[] = [];
  if (s?.bookings?.awaitingApproval) items.push({ text: `${n(s.bookings.awaitingApproval, "booking", "bookings")} to approve`, tab: "bookings" });
  if (s?.bookings?.amendmentRequests) items.push({ text: `${n(s.bookings.amendmentRequests, "amendment request", "amendment requests")} to review`, tab: "bookings" });
  if (s?.finance?.proofsPending.count) items.push({ text: `${n(s.finance.proofsPending.count, "payment receipt", "payment receipts")} to verify`, tab: "payments" });
  if (overdue) items.push({ text: `${n(overdue, "booking", "bookings")} unpaid after the trip started`, tab: "due" });
  if (pendingDocs) items.push({ text: `${n(pendingDocs, "agency document", "agency documents")} to check`, tab: "kyc" });
  if (items.length === 0) return null;
  return (
    <AdminCard className="overflow-hidden">
      <h2 className="border-b border-slate-200 px-6 py-3.5 text-sm font-semibold text-slate-900">Needs attention</h2>
      <ul className="divide-y divide-slate-100">
        {items.map((i) => (
          <li key={i.text}>
            <button type="button" onClick={() => onOpen(i.tab)} className="flex w-full items-center justify-between gap-3 px-6 py-3 text-left text-sm text-slate-900 outline-none transition-colors hover:bg-slate-50 focus-visible:bg-slate-100">
              {i.text}<ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
          </li>
        ))}
      </ul>
    </AdminCard>
  );
}

export function PartnerRecentActivity({ partnerId, onOpenAll }: { partnerId: string; onOpenAll: () => void }) {
  const { data, error } = useB2BAuditLog({ partnerId, page: 1, perPage: 5 });
  return (
    <AdminCard className="p-6">
      <SectionTitle title="Recent activity" action={<AdminButton variant="ghost" size="sm" onClick={onOpenAll}>View all</AdminButton>} />
      {error ? <Alert variant="error" message={getErrorMessage(error)} />
        : !data ? <div aria-hidden className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-4 animate-pulse rounded bg-slate-100" />)}</div>
        : data.items.length === 0 ? <p className="text-sm text-slate-500">No activity yet.</p>
        : (
          <ul className="space-y-3">
            {data.items.map((e) => (
              <li key={e.id} className="flex items-baseline justify-between gap-4 text-sm">
                <p className="min-w-0 break-words text-slate-900">{e.actionTitle ?? e.actionKey} <span className="text-slate-500">by {e.actor?.name || e.actor?.email || (e.loggerType === "system" ? "the system" : "an unknown user")}</span></p>
                <time dateTime={e.createdAt} className="shrink-0 text-xs tabular-nums text-slate-500">{formatDateTime(e.createdAt)}</time>
              </li>
            ))}
          </ul>
        )}
    </AdminCard>
  );
}
