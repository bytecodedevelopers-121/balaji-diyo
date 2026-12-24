import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Ban, Check, FileText, MessageSquareWarning, Printer, X } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { AdminButton, AdminCanvas, AdminCard, Pill, SectionTitle, type PillTone } from "@/components/b2b/admin-kit";
import { BookingActionDialog } from "@/components/b2b/BookingDialogs";
import { allowedActions, type BookingAction } from "@/components/b2b/booking-actions";
import { BalanceBar, PaymentHistoryList } from "@/components/b2b/BookingPayments";
import { bookingBalance } from "@/components/b2b/booking-money";
import { ProofReview } from "@/components/b2b/ProofReview";
import { AgencyMark, BookingStatusBadge, PaymentStatusBadge } from "@/components/b2b/b2b-ui";
import { LoadingBlock, MoneyCard, linkClass } from "@/components/b2b/ops-ui";
import { EntryTypePill, SignedAmount } from "@/components/b2b/wallet-console";
import { bookingCurrency, bookingRef, formatDateTime, formatDay, formatMoney, fromCents, travelCountdown } from "@/components/b2b/b2b-helpers";
import { useB2BBooking } from "@/hooks/queries/useB2BOps";
import { usePermission } from "@/hooks/usePermission";
import { b2bBookingOps, b2bProofOps } from "@/services/b2b-ops.service";
import { getErrorMessage } from "@/lib/apiError";
import { openPrivateFile } from "@/lib/openFile";
import { toast } from "@/lib/toast";
import { cn } from "@/utils";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import { TRAVELLER_DOC_LABELS, type AnyB2BBooking, type B2BBooking, type BookingAmendment, type BookingTraveller } from "@/types/b2b";

const openFile = (url: string) => { openPrivateFile(url).catch((e) => toast.error(getErrorMessage(e, "The file could not be opened."))); };

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-0.5 break-words text-sm text-slate-900">{children}</dd></div>
);
const Line = ({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) => (
  <div className="flex items-baseline justify-between gap-4 py-2 text-sm"><dt className="text-slate-500">{label}</dt><dd className={cn("text-right tabular-nums text-slate-900", strong && "font-semibold")}>{children}</dd></div>
);

const ACTION_BUTTON: Record<BookingAction, { label: string; icon?: typeof Ban; variant: "primary" | "secondary" | "danger-outline" }> = {
  cancel: { label: "Cancel booking", icon: Ban, variant: "danger-outline" },
  reject: { label: "Reject", icon: X, variant: "danger-outline" },
  changes: { label: "Request changes", icon: MessageSquareWarning, variant: "secondary" },
  approve: { label: "Approve", icon: Check, variant: "primary" },
  amendment: { label: "Review amendment", variant: "primary" },
};
const ACTION_ORDER: BookingAction[] = ["cancel", "reject", "changes", "approve", "amendment"];

export default function B2BBookingDetailPage() {
  const { id = "" } = useParams();
  const { data, error, isLoading, refetch } = useB2BBooking(id);
  const b: AnyB2BBooking | undefined = data;
  useEffect(() => { document.title = `${b ? bookingRef(b) : "Booking"} | B2B Bookings | ${COMPANY_INFO.name} Admin`; }, [b]);
  return (
    <AdminCanvas>
      <div className="space-y-6">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm print:hidden">
          <Link to={PATHS.B2B_BOOKINGS} className="inline-flex items-center gap-1.5 font-medium text-slate-500 transition-colors hover:text-slate-900"><ArrowLeft className="h-4 w-4" />B2B Bookings</Link>
          {b && <><span aria-hidden className="text-slate-300">/</span><span aria-current="page" className="font-mono text-xs text-slate-700">{bookingRef(b)}</span></>}
        </nav>
        {b ? <Detail b={b} /> : isLoading ? <LoadingBlock label="Loading booking" /> : (
          <div className="space-y-3"><Alert variant="error" title="Could not load this booking" message={getErrorMessage(error)} /><AdminButton variant="secondary" size="sm" onClick={() => void refetch()}>Try again</AdminButton></div>
        )}
      </div>
    </AdminCanvas>
  );
}

function Detail({ b }: { b: AnyB2BBooking }) {
  const canAct = usePermission("update:b2b_booking");
  const canSeeMoney = usePermission("read:b2b_finance");
  const canVerify = usePermission("update:b2b_finance");
  const canSeeAgency = usePermission("read:b2b_partner");
  const [action, setAction] = useState<BookingAction | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);

  const full = b.kind === "BOOKING" ? b : null;
  const currency = bookingCurrency(b);
  const actions = canAct ? ACTION_ORDER.filter((a) => allowedActions(b).includes(a)) : [];
  const balance = full && bookingBalance(full);
  const cancelled = b.b2bStatus === "CANCELLED";

  return (
    <>
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-semibold tracking-tight text-slate-900">{bookingRef(b)}</h1>
            <BookingStatusBadge status={b.b2bStatus} />
            {full && <PaymentStatusBadge status={full.paymentStatus} />}
          </div>
          <p className="mt-1 text-sm text-slate-500">{full ? "Departure booking" : "Custom request"} · booked {formatDateTime(b.createdAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <AdminButton variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" />Print</AdminButton>
          {actions.map((a) => {
            const { label, icon: Icon, variant } = ACTION_BUTTON[a];
            return <AdminButton key={a} variant={variant} onClick={() => setAction(a)}>{Icon && <Icon className="h-4 w-4" />}{label}</AdminButton>;
          })}
        </div>
      </header>

      {b.b2bStatusReason && <Alert variant={cancelled ? "warning" : "info"} title="Note on this booking" message={b.b2bStatusReason} />}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MoneyCard label="Net price" value={b.netPayable ? formatMoney(b.netPayable, currency) : "To be agreed"} note={full ? `Client price ${formatMoney(full.totalPrice, currency)}` : "Set when the request is approved"} />
        {full && balance ? (
          <>
            <MoneyCard label={cancelled ? "Kept after cancelling" : "Paid"} value={formatMoney(full.amountPaid, currency)} tone={!cancelled && balance.total > 0 && balance.outstanding <= 0 ? "emerald" : undefined} note={balance.installments > 0 ? `${balance.installments} ${balance.installments === 1 ? "payment" : "payments"} received` : "No payments yet"} />
            {!cancelled && <MoneyCard label="Still due" value={formatMoney(full.outstanding, currency)} tone={balance.outstanding > 0 ? "amber" : undefined} note={balance.pending > 0 ? `${formatMoney(fromCents(balance.pending), currency)} awaiting verification` : balance.outstanding > 0 ? "Nothing awaiting verification" : "Paid in full"} />}
          </>
        ) : null}
        <MoneyCard label="Travel" value={formatDay(b.startDate)} note={`${travelCountdown(b.startDate)} · ${b.numberOfTraveller} ${b.numberOfTraveller === 1 ? "traveller" : "travellers"}`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <AdminCard className="p-6">
            <SectionTitle title="Trip" />
            <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Package">{b.package?.title ?? "—"}</Field>
              <Field label="Departure">{formatDay(b.startDate)}</Field>
              <Field label="Return">{b.endDate ? formatDay(b.endDate) : "—"}</Field>
              {full && <Field label="Lead contact">{full.fullName}<span className="block text-xs text-slate-500">{full.email}</span></Field>}
              {full?.pickupDetails && <Field label="Pickup">{full.pickupDetails}</Field>}
              {b.kind === "CUSTOM" && b.specialRequirement && <Field label="Special requirements">{b.specialRequirement}</Field>}
            </dl>
          </AdminCard>

          <AdminCard className="p-6">
            <SectionTitle title={`Travellers (${b.travellers.length})`} description={full?.docsReady ? `${full.docsReady.ready} of ${full.docsReady.total} have every required document` : undefined} />
            {b.travellers.length === 0 ? <p className="text-sm text-slate-500">No traveller details yet.</p> : (
              <ul className="grid gap-3 lg:grid-cols-2">{b.travellers.map((t) => <Traveller key={t.id} t={t} bookingId={full ? b.id : null} />)}</ul>
            )}
          </AdminCard>

          {full && balance && (
            <AdminCard className="p-6">
              <SectionTitle title="Payments" action={balance.pendingCount > 0 ? <Pill tone="amber">{balance.pendingCount} {balance.pendingCount === 1 ? "receipt" : "receipts"} to verify</Pill> : undefined} />
              <div className="space-y-4">
                {balance.total > 0 && !cancelled && <BalanceBar balance={balance} currency={currency} />}
                <PaymentHistoryList booking={full} action={(r) => canSeeMoney && (r.kind === "pending" || r.kind === "rejected") ? (
                  <>
                    <AdminButton size="sm" variant={r.kind === "pending" && canVerify ? "primary" : "secondary"} onClick={() => setReviewing(r.id)}>{r.kind === "pending" && canVerify ? "Review receipt" : "Open receipt"}</AdminButton>
                    <AdminButton size="sm" variant="ghost" onClick={() => openFile(b2bProofOps.receiptUrl(r.id))}>View file</AdminButton>
                  </>
                ) : null} />
              </div>
            </AdminCard>
          )}

          {full && full.amendments.length > 0 && <Amendments rows={full.amendments} currency={currency} />}
          {full?.ledger && full.ledger.length > 0 && <WalletMovements booking={full} />}
        </div>

        <aside className="space-y-6">
          <AdminCard className="p-6">
            <SectionTitle title="Agency" />
            <div className="flex items-start gap-3">
              <AgencyMark name={b.b2bPartner?.legalName ?? "?"} />
              <div className="min-w-0">
                {b.b2bPartner && canSeeAgency ? <Link to={PATHS.B2B_PARTNER_DETAIL(b.b2bPartner.id)} className={linkClass}>{b.b2bPartner.legalName}</Link> : <p className="font-medium text-slate-900">{b.b2bPartner?.legalName ?? "—"}</p>}
                <p className="mt-0.5 font-mono text-xs text-slate-500">{b.b2bPartner?.partnerCode}</p>
              </div>
            </div>
          </AdminCard>

          {full && (
            <AdminCard className="p-6">
              <SectionTitle title="Price" />
              <dl className="divide-y divide-slate-100">
                <Line label="Client price">{formatMoney(full.totalPrice, currency)}</Line>
                {Number(full.commissionAmount) > 0 && <Line label="Commission">−{formatMoney(full.commissionAmount ?? 0, currency)}</Line>}
                {Number(full.agentMarkup) > 0 && <Line label="Agency markup">{formatMoney(full.agentMarkup ?? 0, currency)}</Line>}
                <Line label="Net price" strong>{full.netPayable ? formatMoney(full.netPayable, currency) : "—"}</Line>
              </dl>
            </AdminCard>
          )}

          {full?.settlement && (
            <AdminCard className="p-6">
              <SectionTitle title="How it was paid" />
              <dl className="divide-y divide-slate-100">
                <Line label="From the wallet">{formatMoney(full.settlement.walletPaid, currency)}</Line>
                {Number(full.settlement.manual) > 0 && <Line label="By verified transfer">{formatMoney(full.settlement.manual ?? 0, currency)}</Line>}
                {Number(full.settlement.refunded) > 0 && <Line label="Refunded to the wallet">{formatMoney(full.settlement.refunded, currency)}</Line>}
              </dl>
            </AdminCard>
          )}
        </aside>
      </div>

      {action && <BookingActionDialog action={action} booking={b} onClose={() => setAction(null)} />}
      {reviewing && <ProofReview id={reviewing} onClose={() => setReviewing(null)} />}
    </>
  );
}

function Traveller({ t, bookingId }: { t: BookingTraveller; bookingId: string | null }) {
  const required = t.requiredDocs ?? [];
  // Extra uploads are shown as well, so nothing the agency sent is hidden from staff.
  const extra = (t.documents ?? []).filter((d) => !required.includes(d.docType));
  const file = (docId: string) => openFile(b2bBookingOps.travellerDocUrl(bookingId as string, t.id, docId));
  const chip = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium";
  return (
    <li className="rounded-lg border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><p className="break-words text-sm font-medium text-slate-900">{t.fullName}</p><p className="break-words text-xs text-slate-500">{[t.email, t.mobileNumber].filter(Boolean).join(" · ")}</p></div>
        {t.isLead && <Pill tone="slate" dot={false}>Lead</Pill>}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
        <Field label="Nationality">{t.nationality}</Field>
        <Field label="Passport / ID">{t.passportNo ?? "—"}{t.passportExpiry && <span className="block text-xs text-slate-500">Expires {formatDay(t.passportExpiry)}</span>}</Field>
        {t.dateOfBirth && <Field label="Date of birth">{formatDay(t.dateOfBirth)}</Field>}
        {t.emergencyContact && <Field label="Emergency contact">{t.emergencyContact}</Field>}
        {t.dietary && <Field label="Dietary">{t.dietary}</Field>}
      </dl>
      {bookingId && (
        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
          {(t.issues ?? []).map((i) => <p key={i.code} className={cn("text-xs", i.severity === "blocker" ? "text-red-700" : "text-amber-700")}>{i.message}</p>)}
          <div className="flex flex-wrap gap-1.5">
            {required.map((type) => {
              const doc = t.documents?.find((d) => d.docType === type);
              return doc
                ? <button key={type} type="button" onClick={() => file(doc.id)} className={cn(chip, "bg-emerald-50 text-emerald-800 hover:underline")}><FileText aria-hidden className="h-3 w-3" />{TRAVELLER_DOC_LABELS[type]}</button>
                : <span key={type} className={cn(chip, "bg-slate-100 text-slate-600")}>{TRAVELLER_DOC_LABELS[type]}: missing</span>;
            })}
            {extra.map((d) => <button key={d.id} type="button" onClick={() => file(d.id)} className={cn(chip, "bg-slate-100 text-slate-700 hover:underline")}><FileText aria-hidden className="h-3 w-3" />{TRAVELLER_DOC_LABELS[d.docType] ?? d.fileName}</button>)}
            {required.length === 0 && extra.length === 0 && <span className="text-xs text-slate-500">No documents required</span>}
          </div>
        </div>
      )}
    </li>
  );
}

const AMENDMENT: Record<BookingAmendment["status"], { label: string; tone: PillTone }> = { PENDING: { label: "Open", tone: "amber" }, APPROVED: { label: "Approved", tone: "emerald" }, REJECTED: { label: "Rejected", tone: "red" } };

function Amendments({ rows, currency }: { rows: BookingAmendment[]; currency: string }) {
  return (
    <AdminCard className="p-6">
      <SectionTitle title="Amendments" />
      <ul className="divide-y divide-slate-100">
        {rows.map((a) => {
          const delta = Number(a.priceDelta ?? 0);
          const what = [a.payload.paxCount !== undefined && `${a.payload.paxCount} travellers`, a.payload.departureId && "Different departure", a.payload.travellers && "New traveller details"].filter(Boolean).join(" · ");
          return (
            <li key={a.id} className="flex items-start justify-between gap-4 py-3 text-sm first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="break-words text-slate-900">{a.reason ?? "No reason given"}</p>
                <p className="mt-0.5 text-xs text-slate-500">{[what, formatDateTime(a.createdAt)].filter(Boolean).join(" · ")}</p>
                {a.resolutionNote && <p className="mt-1 text-xs text-slate-600">Staff note: {a.resolutionNote}</p>}
              </div>
              <div className="shrink-0 text-right">
                <Pill tone={AMENDMENT[a.status].tone}>{AMENDMENT[a.status].label}</Pill>
                {delta !== 0 && <p className="mt-1 text-xs tabular-nums text-slate-600">{delta > 0 ? "+" : "−"}{formatMoney(Math.abs(delta), currency)}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </AdminCard>
  );
}

function WalletMovements({ booking }: { booking: B2BBooking }) {
  return (
    <AdminCard className="p-6">
      <SectionTitle title="Wallet movements for this booking" />
      <ul className="divide-y divide-slate-100">
        {(booking.ledger ?? []).map((e) => (
          <li key={e.id} className="flex items-start justify-between gap-4 py-3 text-sm first:pt-0 last:pb-0">
            <div className="min-w-0"><EntryTypePill type={e.entryType} /><p className="mt-1 break-words text-xs text-slate-500">{[formatDateTime(e.createdAt), e.description].filter(Boolean).join(" · ")}</p></div>
            <SignedAmount amount={e.amount} currency={e.currency} direction={e.direction} />
          </li>
        ))}
      </ul>
    </AdminCard>
  );
}
