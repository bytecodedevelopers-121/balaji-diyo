"use client";

import { useState } from "react";
import { staff, useAction, useQuery, errorMessage, type Page } from "../lib/api";
import { formatDate, formatMoney, LEDGER_TYPE_LABEL } from "../lib/format";
import { Alert, Badge, Btn, DataTable, Input, Modal, PageHeader, Pager, SearchInput, Select, Textarea, type Column } from "../components/ui";
import { BookingStatusBadge, PaymentStatusBadge } from "../components/badges";
import { useCan } from "../components/session";
import { TRAVELLER_DOC_LABELS, type AnyB2BBooking, type BookingStatus, type FundingMethod, type PaymentStatus } from "../types";
import { Needs, PackageSelect, PartnerSelect, qkey, useDepartures, usePage } from "./common";

type Tab = "PENDING_APPROVAL" | "CHANGES_REQUESTED" | "PENDING_PAYMENT" | "OVERDUE" | "AMENDMENT_REQUESTED" | "ALL";
type Dialog = { kind: "approve" | "reject" | "changes" | "amendment" | "cancel" | "view"; booking: AnyB2BBooking } | null;

const TABS: { id: Tab; label: string }[] = [
  { id: "PENDING_APPROVAL", label: "Pending approval" },
  { id: "CHANGES_REQUESTED", label: "Waiting for agency" },
  { id: "PENDING_PAYMENT", label: "Awaiting advance" },
  { id: "OVERDUE", label: "Overdue balances" },
  { id: "AMENDMENT_REQUESTED", label: "Amendments" },
  { id: "ALL", label: "All bookings" },
];
const ref = (b: AnyB2BBooking) => (b.kind === "BOOKING" ? b.reference : `CUSTOM-${b.id.slice(-6).toUpperCase()}`);
const opts = (vals: readonly string[]) => vals.map((s) => ({ value: s, label: s.replace(/_/g, " ").toLowerCase() }));

export function BookingsOps() {
  return <Needs perm="read:b2b_booking"><Inner /></Needs>;
}

function Inner() {
  const canAct = useCan("update:b2b_booking");
  const { page, setPage, reset } = usePage();
  const [tab, setTab] = useState<Tab>("PENDING_APPROVAL");
  const [kind, setKind] = useState<"BOOKING" | "CUSTOM">("BOOKING");
  const [status, setStatus] = useState<BookingStatus | "">("");
  const [q, setQ] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [departureId, setDepartureId] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const departures = useDepartures(packageId);

  const effectiveStatus = tab === "ALL" ? status || undefined : tab === "OVERDUE" ? undefined : tab;
  const effectiveKind = tab === "ALL" || tab === "PENDING_APPROVAL" ? kind : "BOOKING";
  const params = {
    page, perPage: 15, kind: effectiveKind, status: effectiveStatus, overdue: tab === "OVERDUE" ? true : undefined, q: q || undefined,
    ...(tab === "ALL" ? { partnerId, packageId, departureId, paymentStatus, from, to } : {}),
  };
  const list = useQuery<Page<AnyB2BBooking>>(qkey("ops-bookings", params), () => staff.get<Page<AnyB2BBooking>>("bookings", params));
  const rows = list.data?.items ?? [];
  const meta = list.data?.meta;
  const done = () => { setDialog(null); list.reload(); };

  const columns: Column<AnyB2BBooking>[] = [
    { key: "ref", header: "Reference", render: (b) => <span className="font-mono font-medium text-neutral-900">{ref(b)}</span> },
    { key: "partner", header: "Partner", render: (b) => <div><p>{b.b2bPartner?.legalName ?? "—"}</p><p className="text-xs text-neutral-500">{b.b2bPartner?.partnerCode}</p></div> },
    { key: "pkg", header: "Package / travel", render: (b) => <div><p>{b.package?.title ?? "—"}</p><p className="text-xs text-neutral-500">{formatDate(b.startDate)} · {b.numberOfTraveller} pax</p></div> },
    { key: "net", header: "Net", render: (b) => (b.netPayable ? formatMoney(b.netPayable) : <span className="text-neutral-400">to be agreed</span>) },
    { key: "paid", header: "Paid / due", render: (b) => b.kind === "BOOKING" ? <div><p>{formatMoney(b.amountPaid)}</p>{Number(b.outstanding) > 0 && <p className={`text-xs ${b.overdue ? "font-medium text-red-600" : "text-neutral-500"}`}>{formatMoney(b.outstanding)} due{b.balanceDueAt ? ` · ${formatDate(b.balanceDueAt)}` : ""}</p>}</div> : <span className="text-neutral-400">—</span> },
    { key: "status", header: "Status", render: (b) => <div className="flex flex-col items-start gap-1"><BookingStatusBadge status={b.b2bStatus} />{b.kind === "BOOKING" && <PaymentStatusBadge status={b.paymentStatus} overdue={b.overdue} />}</div> },
    { key: "act", header: "", render: (b) => (
      <div className="flex flex-wrap gap-1.5">
        <Btn variant="ghost" size="sm" onClick={() => setDialog({ kind: "view", booking: b })}>View</Btn>
        {canAct && b.b2bStatus === "PENDING_APPROVAL" && b.kind === "BOOKING" && <Btn variant="outline" size="sm" onClick={() => setDialog({ kind: "changes", booking: b })}>Request changes</Btn>}
        {canAct && b.b2bStatus === "PENDING_APPROVAL" && <Btn size="sm" onClick={() => setDialog({ kind: "approve", booking: b })}>Approve</Btn>}
        {canAct && (b.b2bStatus === "PENDING_APPROVAL" || b.b2bStatus === "CHANGES_REQUESTED") && <Btn variant="danger" size="sm" onClick={() => setDialog({ kind: "reject", booking: b })}>Reject</Btn>}
        {canAct && b.kind === "BOOKING" && b.b2bStatus === "AMENDMENT_REQUESTED" && <Btn size="sm" onClick={() => setDialog({ kind: "amendment", booking: b })}>Review amendment</Btn>}
        {canAct && b.kind === "BOOKING" && (b.b2bStatus === "CONFIRMED" || b.b2bStatus === "AMENDMENT_REQUESTED") && <Btn variant="outline" size="sm" onClick={() => setDialog({ kind: "cancel", booking: b })}>Cancel</Btn>}
      </div>
    ) },
  ];

  return (
    <div>
      <PageHeader title="B2B bookings" subtitle="Review, approve and manage agency bookings." action={<Btn size="sm" variant="outline" onClick={() => staff.download("reports/bookings.csv", { from: "2000-01-01", ...(effectiveStatus ? { status: effectiveStatus } : {}) }, `b2b-bookings-${new Date().toISOString().slice(0, 10)}.csv`).catch((e) => setExportError(errorMessage(e)))}>Export CSV</Btn>} />
      {exportError && <div className="mb-3"><Alert variant="error" onClose={() => setExportError(null)}>{exportError}</Alert></div>}
      <div className="mb-4 flex flex-wrap gap-2 border-b border-neutral-200">
        {TABS.map((t) => (
          <button key={t.id} type="button" onClick={() => { setTab(t.id); reset(); }} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === t.id ? "border-(--b2b-accent) text-(--b2b-accent)" : "border-transparent text-neutral-500 hover:text-neutral-700"}`}>{t.label}</button>
        ))}
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_200px]">
        <SearchInput value={q} onChange={(v) => { setQ(v); reset(); }} placeholder="Search BA number, name, email…" />
        <Select aria-label="Type" value={effectiveKind} disabled={tab !== "ALL" && tab !== "PENDING_APPROVAL"} options={[{ value: "BOOKING", label: "Departure bookings" }, { value: "CUSTOM", label: "Custom requests" }]} onChange={(e) => { setKind(e.target.value as "BOOKING" | "CUSTOM"); reset(); }} />
        {tab === "ALL" && <Select aria-label="Status" value={status} placeholder="All statuses" options={opts(["PENDING_APPROVAL", "PENDING_PAYMENT", "CONFIRMED", "AMENDMENT_REQUESTED", "COMPLETED", "CANCELLED", "EXPIRED"])} onChange={(e) => { setStatus(e.target.value as BookingStatus | ""); reset(); }} />}
      </div>
      {tab === "ALL" && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <PartnerSelect aria-label="Agency" placeholder="All agencies" value={partnerId} onChange={(e) => { setPartnerId(e.target.value); reset(); }} />
          <PackageSelect aria-label="Package" placeholder="All packages" value={packageId} onChange={(e) => { setPackageId(e.target.value); setDepartureId(""); reset(); }} />
          <Select aria-label="Departure" value={departureId} disabled={!packageId} placeholder={packageId ? "All departures" : "Pick a package first"} options={(departures.data?.items ?? []).map((d) => ({ value: d.id, label: formatDate(d.departureDate) }))} onChange={(e) => { setDepartureId(e.target.value); reset(); }} />
          <Select aria-label="Payment status" value={paymentStatus} placeholder="Any payment status" options={opts(["UNPAID", "PARTIALLY_PAID", "PAID", "PARTIALLY_REFUNDED", "REFUNDED"])} onChange={(e) => { setPaymentStatus(e.target.value as PaymentStatus | ""); reset(); }} />
          <Input aria-label="Created from" type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); reset(); }} />
          <Input aria-label="Created to" type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); reset(); }} />
        </div>
      )}
      {list.error && <Alert variant="error">{list.error}</Alert>}
      <DataTable columns={columns} rows={rows} loading={list.loading} empty={tab === "ALL" ? "No bookings" : tab === "OVERDUE" ? "No overdue balances" : "Nothing waiting for review"} />
      {meta && <div className="mt-3"><Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={setPage} /></div>}

      {dialog?.kind === "view" && <ViewDialog id={dialog.booking.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === "approve" && <ApproveDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
      {dialog?.kind === "changes" && <ChangesDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
      {dialog?.kind === "reject" && <RejectDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
      {dialog?.kind === "amendment" && dialog.booking.kind === "BOOKING" && <AmendmentDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
      {dialog?.kind === "cancel" && <CancelDialog booking={dialog.booking} onDone={done} onClose={() => setDialog(null)} />}
    </div>
  );
}

const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="flex justify-between gap-3"><dt className="text-neutral-600">{k}</dt><dd className="text-right">{children}</dd></div>;

function ViewDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: b, error } = useQuery<AnyB2BBooking>(`ops-booking:${id}`, () => staff.get<AnyB2BBooking>(`bookings/${id}`));
  const [fileError, setFileError] = useState<string | null>(null);
  return (
    <Modal open wide onClose={onClose} title={b ? ref(b) : "Booking"} footer={<div className="flex justify-end"><Btn variant="secondary" onClick={onClose}>Close</Btn></div>}>
      {error && <Alert variant="error">{error}</Alert>}
      {!b ? !error && <p className="text-sm text-neutral-500">Loading…</p> : (
        <div className="space-y-4 text-sm">
          {fileError && <Alert variant="error" onClose={() => setFileError(null)}>{fileError}</Alert>}
          <div className="flex flex-wrap items-center gap-3"><BookingStatusBadge status={b.b2bStatus} /><span className="text-neutral-600">{b.b2bPartner?.legalName}</span></div>
          {b.b2bStatusReason && <Alert variant="info">{b.b2bStatusReason}</Alert>}
          <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            <Row k="Package">{b.package?.title}</Row>
            <Row k="Travel">{formatDate(b.startDate)}</Row>
            <Row k="Travellers">{b.numberOfTraveller}</Row>
            <Row k="Net payable">{b.netPayable ? formatMoney(b.netPayable) : "—"}</Row>
            {b.kind === "BOOKING" && <><Row k="Client price">{formatMoney(b.totalPrice)}</Row><Row k="Commission / markup">{formatMoney(b.commissionAmount ?? 0)} / {formatMoney(b.agentMarkup ?? 0)}</Row></>}
          </dl>
          {b.kind === "BOOKING" && (
            <div className="rounded-lg border border-neutral-100 p-3">
              <div className="mb-2 flex items-center gap-2"><p className="font-medium">Payments</p><PaymentStatusBadge status={b.paymentStatus} overdue={b.overdue} /></div>
              <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-3">
                <Row k="Paid">{formatMoney(b.amountPaid)}</Row>
                <Row k="Due">{formatMoney(b.outstanding)}</Row>
                <Row k={b.b2bStatus === "PENDING_PAYMENT" ? "Advance by" : "Balance by"}>{(b.b2bStatus === "PENDING_PAYMENT" ? b.advanceDueAt : b.balanceDueAt) ? formatDate((b.b2bStatus === "PENDING_PAYMENT" ? b.advanceDueAt : b.balanceDueAt) as string) : "—"}</Row>
              </dl>
              {(b.payments?.length ?? 0) > 0 && <ul className="mt-2 divide-y divide-neutral-100">{b.payments?.map((p) => <li key={p.id} className="flex justify-between py-1"><span><span className="font-mono text-xs">{p.receiptNo}</span> · {p.source === "MANUAL" ? "transfer" : p.source.toLowerCase()}{p.direction === "OUT" ? " · refund" : ""} · {formatDate(p.createdAt)}</span><span>{p.direction === "OUT" ? "−" : "+"}{formatMoney(p.amount, p.currency)}</span></li>)}</ul>}
            </div>
          )}
          <div>
            <div className="mb-1 flex items-center gap-2"><p className="font-medium">Travellers</p>{b.kind === "BOOKING" && b.docsReady && <Badge label={`${b.docsReady.ready} of ${b.docsReady.total} documents ready`} color={b.docsReady.ready === b.docsReady.total ? "green" : "yellow"} />}</div>
            <ul className="divide-y divide-neutral-100 text-neutral-700">
              {b.travellers.map((t) => (
                <li key={t.id} className="py-1.5">
                  <p>{t.fullName} · {t.email}{t.isLead ? " (lead)" : ""}{"nationality" in t ? ` · ${t.nationality}` : ""}</p>
                  {b.kind === "BOOKING" && "documents" in t && (
                    <>
                      {(t.issues ?? []).map((i) => <p key={i.code} className={`text-xs ${i.severity === "blocker" ? "text-red-600" : "text-amber-700"}`}>{i.message}</p>)}
                      <p className="mt-0.5 flex flex-wrap gap-2 text-xs">
                        {(t.requiredDocs ?? []).map((type) => {
                          const d = t.documents?.find((x) => x.docType === type);
                          return d
                            ? <button key={type} type="button" className="rounded-full bg-green-50 px-2 py-0.5 text-green-800 hover:underline" onClick={() => staff.openFile(`bookings/${b.id}/travellers/${t.id}/documents/${d.id}/file`).catch((e) => setFileError(errorMessage(e)))}>✓ {TRAVELLER_DOC_LABELS[type]}</button>
                            : <span key={type} className="rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-600">{TRAVELLER_DOC_LABELS[type]} — missing</span>;
                        })}
                      </p>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
          {b.kind === "BOOKING" && b.ledger && b.ledger.length > 0 && (
            <div><p className="mb-1 font-medium">Ledger</p>
              <ul className="divide-y divide-neutral-100">{b.ledger.map((e) => <li key={e.id} className="flex justify-between py-1"><span>{LEDGER_TYPE_LABEL[e.entryType]} <Badge label={e.account.toLowerCase()} /></span><span>{e.direction === "CREDIT" ? "+" : "−"}{formatMoney(e.amount, e.currency)}</span></li>)}</ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

interface DlgProps { booking: AnyB2BBooking; onClose: () => void; onDone: () => void }
const act = (path: string, body: unknown) => staff.send("POST", path, body).then(() => true as const);
const Footer = ({ onClose, back = "Cancel", children }: { onClose: () => void; back?: string; children: React.ReactNode }) => <div className="flex justify-end gap-2"><Btn variant="secondary" onClick={onClose}>{back}</Btn>{children}</div>;

function ApproveDialog({ booking, onClose, onDone }: DlgProps) {
  const isCustom = booking.kind === "CUSTOM";
  const approve = useAction((body: unknown) => act(`bookings/${booking.id}/approve`, body));
  const [net, setNet] = useState("");
  const [funding, setFunding] = useState<FundingMethod | "">("");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const submit = async () => {
    setFormError(null);
    if (isCustom && !(Number(net) > 0)) return setFormError("Enter the agreed net price for this custom booking.");
    if (await approve.run({ note: note || undefined, ...(isCustom ? { netPayable: Number(net) } : {}), ...(funding ? { fundingMethod: funding } : {}) })) onDone();
  };
  return (
    <Modal open onClose={onClose} title={`Approve ${ref(booking)}`} footer={<Footer onClose={onClose}><Btn onClick={submit} loading={approve.pending}>Approve &amp; charge</Btn></Footer>}>
      <div className="space-y-3">
        {(formError ?? approve.error) && <Alert variant="error">{formError ?? approve.error}</Alert>}
        <Alert variant="info">{isCustom ? "Approving charges the agreed net price to the partner's wallet/credit." : `Approving charges ${formatMoney(booking.netPayable ?? 0)} to the partner and locks the seats.`}</Alert>
        {isCustom && <Input label="Agreed net price (USD)" type="number" min={0} step="0.01" value={net} onChange={(e) => setNet(e.target.value)} required />}
        <Select label="Charge to" value={funding} placeholder="As requested by the partner" options={[{ value: "WALLET", label: "Wallet" }, { value: "CREDIT", label: "Credit line" }, { value: "WALLET_THEN_CREDIT", label: "Wallet, then credit" }, ...(isCustom ? [] : [{ value: "TRANSFER", label: "Transfer (advance, then balance)" }])]} onChange={(e) => setFunding(e.target.value as FundingMethod | "")} />
        <Textarea label="Note to the partner (optional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  );
}

function ChangesDialog({ booking, onClose, onDone }: DlgProps) {
  const ask = useAction((message: string) => act(`bookings/${booking.id}/request-changes`, { message }));
  const [message, setMessage] = useState("");
  return (
    <Modal open onClose={onClose} title={`Request changes · ${ref(booking)}`} footer={<Footer onClose={onClose}><Btn loading={ask.pending} disabled={message.trim().length < 3} onClick={async () => { if (await ask.run(message.trim())) onDone(); }}>Send to agency</Btn></Footer>}>
      <div className="space-y-3">
        {ask.error && <Alert variant="error">{ask.error}</Alert>}
        <Alert variant="info">The agency is emailed, sees your note on the booking, updates it and resubmits. Seats stay reserved while they do.</Alert>
        <Textarea label="What should change?" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} />
      </div>
    </Modal>
  );
}

function RejectDialog({ booking, onClose, onDone }: DlgProps) {
  const reject = useAction((reason: string) => act(`bookings/${booking.id}/reject`, { reason }));
  const [reason, setReason] = useState("");
  return (
    <Modal open onClose={onClose} title={`Reject ${ref(booking)}`} footer={<Footer onClose={onClose}><Btn variant="danger" disabled={reason.trim().length < 3} loading={reject.pending} onClick={async () => { if (await reject.run(reason.trim())) onDone(); }}>Reject</Btn></Footer>}>
      <div className="space-y-3">{reject.error && <Alert variant="error">{reject.error}</Alert>}<Textarea label="Reason (shown to the partner)" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
    </Modal>
  );
}

function AmendmentDialog({ booking, onClose, onDone }: Omit<DlgProps, "booking"> & { booking: Extract<AnyB2BBooking, { kind: "BOOKING" }> }) {
  const pending = booking.amendments.find((a) => a.status === "PENDING");
  const resolve = useAction((action: "APPROVE" | "REJECT", note: string) => act(`bookings/${booking.id}/amendment/resolve`, { action, note: note || undefined }));
  const [note, setNote] = useState("");
  const go = async (action: "APPROVE" | "REJECT") => { if (await resolve.run(action, note)) onDone(); };
  return (
    <Modal open onClose={onClose} title={`Amendment for ${booking.reference}`} footer={<Footer onClose={onClose} back="Close"><Btn variant="danger" loading={resolve.pending} onClick={() => go("REJECT")}>Reject</Btn><Btn loading={resolve.pending} onClick={() => go("APPROVE")}>Approve</Btn></Footer>}>
      <div className="space-y-3 text-sm">
        {resolve.error && <Alert variant="error">{resolve.error}</Alert>}
        {pending ? (
          <>
            <p><span className="font-medium">Partner&apos;s reason:</span> {pending.reason}</p>
            <ul className="list-inside list-disc">
              {pending.payload.paxCount !== undefined && <li>Travellers: {booking.numberOfTraveller} → {pending.payload.paxCount}</li>}
              {pending.payload.departureId && <li>Move to a different departure</li>}
              {pending.payload.travellers && <li>Replace traveller details ({pending.payload.travellers.length})</li>}
            </ul>
            <Alert variant="info">Approving re-prices the booking with current rules and charges or refunds the difference. If seats are no longer available the approval fails and nothing changes.</Alert>
          </>
        ) : <p>No pending amendment.</p>}
        <Textarea label="Note (optional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  );
}

function CancelDialog({ booking, onClose, onDone }: DlgProps) {
  const cancel = useAction((body: unknown) => act(`bookings/${booking.id}/cancel`, body));
  const [reason, setReason] = useState("");
  const [penalty, setPenalty] = useState("");
  return (
    <Modal open onClose={onClose} title={`Cancel ${ref(booking)}`} footer={<Footer onClose={onClose} back="Back"><Btn variant="danger" disabled={reason.trim().length < 3} loading={cancel.pending} onClick={async () => { if (await cancel.run({ reason: reason.trim(), ...(penalty !== "" ? { penaltyAmount: Number(penalty) } : {}) })) onDone(); }}>Cancel booking</Btn></Footer>}>
      <div className="space-y-3">
        {cancel.error && <Alert variant="error">{cancel.error}</Alert>}
        <Input label="Penalty override (USD, optional)" type="number" min={0} step="0.01" value={penalty} onChange={(e) => setPenalty(e.target.value)} hint="Blank = standard schedule by days to departure. 0 = full refund." />
        <Textarea label="Reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}
