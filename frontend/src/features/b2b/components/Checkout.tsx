"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { portal, useAction, useQuery } from "../lib/api";
import { formatDate, formatDateTime, formatMoney } from "../lib/format";
import { BookingStatusBadge } from "./badges";
import { Alert, Btn, Card, Centered, Countdown, PageHeader, Spinner, Textarea } from "./ui";
import { TravellerFields, cleanTravellers, resizeTravellers, validateTravellers } from "./TravellerFields";
import type { AnyB2BBooking, FundingMethod, Hold, MarkupMode, Quote, TravellerInput, WalletSummary } from "../types";

const FUNDING: { value: FundingMethod; label: string; hint: string }[] = [
  { value: "WALLET", label: "Wallet", hint: "Pay from your prepaid balance" },
  { value: "CREDIT", label: "Credit line", hint: "Draw on your postpaid credit limit" },
  { value: "WALLET_THEN_CREDIT", label: "Wallet, then credit", hint: "Use the wallet first and draw the rest on credit" },
  { value: "TRANSFER", label: "Pay by transfer", hint: "Reserve now, pay an advance, then the balance later" },
];

/** Checkout for a seat hold (?holdId=) or a direct booking (?departureId=&packageId=&pax=). The server re-prices on confirm. */
export function Checkout() {
  const params = useSearchParams();
  const router = useRouter();
  const holdId = params.get("holdId") ?? "";
  const holdQ = useQuery<Hold>(holdId ? `hold:${holdId}` : null, () => portal.get(`inventory/holds/${holdId}`));
  const hold = holdQ.data;

  const departureId = hold?.departureId ?? params.get("departureId") ?? "";
  const packageId = hold?.departure.package.id ?? params.get("packageId") ?? "";
  const pax = hold?.seatsHeld ?? Number(params.get("pax") ?? "0");
  const markup = params.get("markup") ?? "";
  const mode = (params.get("mode") as MarkupMode | null) ?? "TOTAL";
  const ready = !!departureId && !!packageId && pax >= 1 && (!holdId || !!hold);

  const quoteA = useAction((body: Record<string, unknown>) => portal.send<Quote>("POST", "pricing/quote", body));
  const walletQ = useQuery<WalletSummary>("checkout-wallet", () => portal.get("wallet/summary"));
  const instantA = useAction((body: Record<string, unknown>) => portal.send<AnyB2BBooking>("POST", "bookings/instant", body));
  const requestA = useAction((body: Record<string, unknown>) => portal.send<AnyB2BBooking>("POST", "bookings/on-request", body));

  const [quote, setQuote] = useState<Quote | null>(null);
  const [travellers, setTravellers] = useState<TravellerInput[]>([]);
  const [funding, setFunding] = useState<FundingMethod>("WALLET");
  const [asRequest, setAsRequest] = useState(false);
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<AnyB2BBooking | null>(null);

  const runQuote = quoteA.run;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    runQuote({ packageId, departureId, paxCount: pax, ...(markup !== "" ? { agentMarkup: Number(markup), agentMarkupMode: mode } : {}) }).then((q) => { if (live && q) setQuote(q); });
    return () => { live = false; };
  }, [ready, packageId, departureId, pax, markup, mode, runQuote]);

  const rows = useMemo(() => resizeTravellers(travellers, Math.max(pax, 0)), [travellers, pax]);
  const wallet = walletQ.data;
  const net = Number(quote?.netPayable ?? 0);
  const ok: Record<FundingMethod, boolean> = {
    WALLET: Number(wallet?.walletBalance ?? 0) >= net,
    CREDIT: !!wallet?.creditEnabled && Number(wallet?.creditAvailable ?? 0) >= net,
    WALLET_THEN_CREDIT: Number(wallet?.walletBalance ?? 0) + (wallet?.creditEnabled ? Number(wallet?.creditAvailable ?? 0) : 0) >= net,
    TRANSFER: true, // nothing is charged at booking; the advance is paid afterwards
  };

  if (!holdId && !(departureId && packageId && pax >= 1)) return <Alert variant="warning">Nothing to check out. Pick a departure from the <Link href="/b2b/packages" className="underline">packages</Link> first.</Alert>;
  if (holdId && holdQ.loading) return <Centered><Spinner /></Centered>;
  if (holdId && (holdQ.error || !hold)) return <Alert variant="error">This hold could not be found.</Alert>;

  // A live hold already secures its seats, but the fresh quote counts them as taken — so a held checkout must not
  // treat "insufficient seats" as a blocker (the server re-validates when it converts the hold).
  const blockers = (quote?.reasons ?? []).filter((b) => !(hold && b.code === "INSUFFICIENT_SEATS"));
  const seatShortage = blockers.length > 0 && blockers.every((b) => b.code === "INSUFFICIENT_SEATS");
  const canInstant = !!quote && blockers.length === 0;
  const mustRequest = !canInstant && seatShortage;
  const requestMode = asRequest || mustRequest;
  const cur = quote?.currency ?? "USD";
  const busy = instantA.pending || requestA.pending;

  const submit = async () => {
    setFormError(null);
    const problem = validateTravellers(rows);
    if (problem) return setFormError(problem);
    const base = { travellers: cleanTravellers(rows), fundingMethod: funding, ...(markup !== "" ? { agentMarkup: Number(markup), agentMarkupMode: mode } : {}) };
    const r = requestMode
      ? await requestA.run({ kind: "DEPARTURE", departureId, paxCount: pax, ...(note.trim() ? { specialRequirement: note.trim() } : {}), ...base })
      : await instantA.run(holdId ? { holdId, ...base } : { departureId, paxCount: pax, ...base });
    if (r) setResult(r);
  };

  if (result) {
    const isBooking = result.kind === "BOOKING";
    return (
      <div className="space-y-4">
        <PageHeader title={result.b2bStatus === "CONFIRMED" ? "Booking confirmed" : result.b2bStatus === "PENDING_PAYMENT" ? "Seats reserved" : "Request submitted"} />
        <Card>
          <div className="flex flex-wrap items-center gap-3">{isBooking && <span className="font-mono text-lg font-semibold">{result.reference}</span>}<BookingStatusBadge status={result.b2bStatus} /></div>
          <p className="mt-3 text-sm text-neutral-600">
            {result.b2bStatus === "PENDING_PAYMENT" && result.kind === "BOOKING"
              ? `Your seats are reserved. Pay the advance of ${formatMoney(result.advanceRequired ?? 0)} by ${formatDateTime(result.advanceDueAt ?? "")} to confirm — otherwise they are released.`
              : result.b2bStatus === "PENDING_APPROVAL"
              ? "Our operations team will review this request. Your wallet and credit are not charged until it is approved; any seats that could be reserved are held while we review."
              : isBooking ? `${formatMoney(result.netPayable ?? 0)} was settled from your ${result.paymentOptions === "B2B_CREDIT" ? "credit line" : result.paymentOptions === "B2B_SPLIT" ? "wallet and credit line" : "wallet"}.` : ""}
          </p>
          <div className="mt-4 flex gap-2"><Btn onClick={() => router.push(`/b2b/bookings/${result.id}`)}>View booking</Btn><Btn variant="outline" onClick={() => router.push("/b2b/packages")}>Back to packages</Btn></div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Checkout" back={{ href: packageId ? `/b2b/packages/${packageId}` : "/b2b/packages", label: "Package" }} crumbs={[{ label: "Packages", href: "/b2b/packages" }, ...(packageId ? [{ label: "Package", href: `/b2b/packages/${packageId}` }] : []), { label: "Checkout" }]} />
      {(formError ?? instantA.error ?? requestA.error ?? quoteA.error) && <Alert variant="error" onClose={() => { setFormError(null); instantA.clearError(); requestA.clearError(); quoteA.clearError(); }}>{formError ?? instantA.error ?? requestA.error ?? quoteA.error}</Alert>}

      <Card>
        <h2 className="mb-3 font-semibold text-neutral-900">Summary</h2>
        {!quote ? (quoteA.pending ? <Spinner /> : <p className="text-sm text-neutral-500">No quote available.</p>) : (
          <>
            {blockers.filter((b) => !(requestMode && b.code === "INSUFFICIENT_SEATS")).map((b) => <div key={b.code} className="mb-2"><Alert variant="error">{b.message}</Alert></div>)}
            {mustRequest && <div className="mb-2"><Alert variant="warning">Not enough seats for an instant booking. You can submit this as an on-request booking for approval.</Alert></div>}
            <dl className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
              <div className="flex justify-between"><dt className="text-neutral-600">Package</dt><dd className="font-medium">{quote.packageTitle}</dd></div>
              <div className="flex justify-between"><dt className="text-neutral-600">Departure</dt><dd className="font-medium">{formatDate(quote.travelDate)}</dd></div>
              <div className="flex justify-between"><dt className="text-neutral-600">Travellers</dt><dd className="font-medium">{quote.paxCount}</dd></div>
              <div className="flex justify-between"><dt className="text-neutral-600">{quote.rateType === "NET" ? "Net rate" : "List price"} / person</dt><dd>{formatMoney(quote.unitPrice, cur)}</dd></div>
              {quote.rateType === "COMMISSIONABLE" && <div className="flex justify-between"><dt className="text-neutral-600">Your commission ({Number(quote.commissionPct ?? 0)}%)</dt><dd>− {formatMoney(quote.commissionAmount, cur)}</dd></div>}
              {Number(quote.agentMarkup) > 0 && <div className="flex justify-between"><dt className="text-neutral-600">Your markup</dt><dd>+ {formatMoney(quote.agentMarkup, cur)}</dd></div>}
              <div className="flex justify-between border-t border-neutral-100 pt-1 font-semibold"><dt>You pay us (net)</dt><dd>{formatMoney(quote.netPayable, cur)}</dd></div>
              <div className="flex justify-between border-t border-neutral-100 pt-1 font-semibold"><dt>Your client sees</dt><dd>{formatMoney(quote.clientDisplayAmount, cur)}</dd></div>
            </dl>
            {hold && <p className="mt-3 text-sm text-neutral-600">Seats held for you: <Countdown expiresAt={hold.expiresAt} /></p>}
          </>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold text-neutral-900">Payment method</h2>
        <div role="radiogroup" aria-label="Payment method" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FUNDING.map((f) => (
            <label key={f.value} className={`cursor-pointer rounded-xl border p-3 text-sm ${funding === f.value ? "border-(--b2b-accent) bg-(--b2b-accent)/10" : "border-neutral-200"} ${!ok[f.value] ? "opacity-60" : ""}`}>
              <input type="radio" name="funding" className="mr-2" checked={funding === f.value} onChange={() => setFunding(f.value)} />
              <span className="font-semibold text-neutral-900">{f.label}</span>
              <p className="mt-1 text-xs text-neutral-500">{f.hint}</p>
              {!ok[f.value] && quote && <p className="mt-1 text-xs text-red-600">Not enough funds for {formatMoney(net, cur)}</p>}
            </label>
          ))}
        </div>
        {wallet && <p className="mt-3 text-xs text-neutral-500">Wallet {formatMoney(wallet.walletBalance, wallet.currency)} · Credit available {formatMoney(wallet.creditAvailable, wallet.currency)} · <Link href="/b2b/wallet" className="text-(--b2b-accent) hover:underline">Add funds</Link></p>}
        {funding === "TRANSFER" && quote && (
          <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
            {quote.paymentPlan.fullUpfront ? (
              <p>The departure is close, so the <strong>full {formatMoney(quote.netPayable, cur)}</strong> is due within 24 hours to keep your seats.</p>
            ) : (
              <p>
                Pay an advance of <strong>{formatMoney(quote.paymentPlan.advanceRequired, cur)}</strong> ({Number(quote.paymentPlan.advancePct)}%) within the next day to confirm your seats, then the balance of{" "}
                <strong>{formatMoney(quote.paymentPlan.balance, cur)}</strong> by <strong>{formatDate(quote.paymentPlan.balanceDueAt)}</strong>.
              </p>
            )}
            <p className="mt-1 text-xs text-blue-800">Pay from your wallet or submit a transfer receipt for each payment. Unpaid bookings are released automatically.</p>
          </div>
        )}
        {requestMode && <p className="mt-2 text-xs text-neutral-500">For on-request bookings nothing is charged until approval; funds are checked then.</p>}
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold text-neutral-900">Travellers</h2>
        <TravellerFields travellers={rows} onChange={setTravellers} disabled={busy} />
        {requestMode && <div className="mt-3"><Textarea label="Special requests (optional)" value={note} onChange={(e) => setNote(e.target.value)} /></div>}
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        {canInstant && <label className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" checked={asRequest} onChange={(e) => setAsRequest(e.target.checked)} /> Submit as on-request (needs approval) instead</label>}
        <Btn onClick={submit} loading={busy} disabled={!quote || (!canInstant && !mustRequest)}>{requestMode ? "Submit request" : `Confirm & pay ${quote ? formatMoney(quote.netPayable, cur) : ""}`}</Btn>
      </div>
    </div>
  );
}
