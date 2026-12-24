"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, Clock, Info, Users, Wallet, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { portal, useAction, useQuery } from "../lib/api";
import { formatBookBy, formatDate, formatLabelledMoney, priceSourceLabel } from "../lib/format";
import { BookingStatusBadge } from "./badges";
import { Alert, Btn, Textarea } from "./ui";
import { FlowDone, FlowHeader, Stepper, FlowLayout, FlowSection, SummaryCard, SummaryRow, SummaryRows, tripEndDate } from "./BookingFlow";
import { TravellerFields, cleanTravellers, resizeTravellers, travellerErrors, validateTravellers } from "./TravellerFields";
import type { AnyB2BBooking, CatalogPackageDetail, Quote, TravellerInput, WalletSummary } from "../types";

const STEPS = ["Departure", "Travellers", "Confirmed"];

/** Checkout for a direct booking (?departureId=&packageId=&pax=). The server re-prices on confirm. */
export function Checkout() {
  const params = useSearchParams();
  const router = useRouter();
  const departureId = params.get("departureId") ?? "";
  const packageId = params.get("packageId") ?? "";
  const pax = Number(params.get("pax") ?? "0");
  const ready = !!departureId && !!packageId && Number.isInteger(pax) && pax >= 1;

  const quoteA = useAction((body: Record<string, unknown>) => portal.send<Quote>("POST", "pricing/quote", body));
  const pkgQ = useQuery<CatalogPackageDetail>(ready ? `catalog-detail:${packageId}` : null, () => portal.get(`packages/${packageId}`));
  const walletQ = useQuery<WalletSummary>("checkout-wallet", () => portal.get("wallet/summary"));
  const instantA = useAction((body: Record<string, unknown>) => portal.send<AnyB2BBooking>("POST", "bookings/instant", body));
  const requestA = useAction((body: Record<string, unknown>) => portal.send<AnyB2BBooking>("POST", "bookings/on-request", body));

  const [quote, setQuote] = useState<Quote | null>(null);
  const [travellers, setTravellers] = useState<TravellerInput[]>([]);
  const [asRequest, setAsRequest] = useState(false);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [result, setResult] = useState<AnyB2BBooking | null>(null);

  const runQuote = quoteA.run;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    runQuote({ packageId, departureId, paxCount: pax }).then((q) => { if (live && q) setQuote(q); });
    return () => { live = false; };
  }, [ready, packageId, departureId, pax, runQuote]);

  const rows = useMemo(() => resizeTravellers(travellers, Math.max(pax, 0)), [travellers, pax]);
  const errors = useMemo(() => travellerErrors(rows), [rows]);
  const completeCount = errors.filter((e) => Object.keys(e).length === 0).length;

  if (!ready) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <Alert variant="warning">Nothing to check out yet. Choose a package and departure first.</Alert>
        <Link href="/b2b/packages" className="mt-4 inline-block text-sm font-medium text-neutral-800 hover:underline">Browse packages</Link>
      </div>
    );
  }

  const wallet = walletQ.data;
  const pkg = pkgQ.data;
  const cur = quote?.currency ?? "USD";
  const net = Number(quote?.netPayable ?? 0);
  // A short balance never blocks a booking: the wallet pays what it can and the rest is added to the amount due.
  const fromWallet = wallet ? Math.min(Math.max(Number(wallet.walletBalance), 0), net) : 0;
  const dueLater = Math.max(net - fromWallet, 0);

  const blockers = quote?.reasons ?? [];
  const seatShortage = blockers.length > 0 && blockers.every((b) => b.code === "INSUFFICIENT_SEATS");
  const canInstant = !!quote && blockers.length === 0;
  const mustRequest = !canInstant && seatShortage;
  const requestMode = asRequest || mustRequest;
  const shownBlockers = blockers.filter((b) => !(requestMode && b.code === "INSUFFICIENT_SEATS"));
  const busy = instantA.pending || requestA.pending;
  const serverError = instantA.error ?? requestA.error ?? quoteA.error;
  const travellerProblem = tried ? validateTravellers(rows) : null;
  const backHref = `/b2b/packages/${packageId}`;

  const submit = async () => {
    setTried(true);
    if (validateTravellers(rows)) {
      document.querySelector("[aria-invalid='true']")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const base = { travellers: cleanTravellers(rows), fundingMethod: "WALLET" as const };
    const r = requestMode
      ? await requestA.run({ kind: "DEPARTURE", departureId, paxCount: pax, ...(note.trim() ? { specialRequirement: note.trim() } : {}), ...base })
      : await instantA.run({ departureId, paxCount: pax, ...base });
    if (r) { setResult(r); document.getElementById("portal-main")?.scrollTo({ top: 0 }); }
  };

  if (result) {
    const isBooking = result.kind === "BOOKING";
    const confirmed = result.b2bStatus === "CONFIRMED";
    return (
      <>
        <div className="flex justify-center pt-2"><Stepper steps={STEPS} current={2} /></div>
        <FlowDone
          tone={confirmed ? "success" : "pending"}
          title={confirmed ? "Booking confirmed" : "Request submitted"}
          reference={isBooking ? result.reference : undefined}
          badge={<BookingStatusBadge status={result.b2bStatus} />}
          actions={<><Btn onClick={() => router.push(`/b2b/bookings/${result.id}`)}>View booking</Btn><Btn variant="outline" onClick={() => router.push("/b2b/packages")}>Book another package</Btn></>}
        >
          {result.b2bStatus === "PENDING_APPROVAL"
            ? "Our operations team will review this request. Your wallet isn't charged and no seats are held until it's approved — we'll notify you either way."
            : isBooking && Number(result.outstanding) > 0
              ? <>{formatLabelledMoney(result.outstanding, cur)} is still due on this booking. Top up your wallet or pay it by bank transfer from the <Link href="/b2b/wallet" className="font-medium text-neutral-900 underline">Wallet</Link> page.</>
              : <>{formatLabelledMoney(result.netPayable ?? 0, cur)} was paid from your wallet. Travellers can add passport and ID details from the booking page any time before departure.</>}
        </FlowDone>
      </>
    );
  }

  return (
    <>
      <FlowHeader
        back={{ href: backHref, label: pkg?.title ?? quote?.packageTitle ?? "Back to package" }}
        title="Checkout"
        subtitle="Add your travellers, then confirm. Prices are re-checked when you confirm."
        steps={STEPS}
        current={1}
      />

      {serverError && <div className="mb-6"><Alert variant="error" onClose={() => { instantA.clearError(); requestA.clearError(); quoteA.clearError(); }}>{serverError}</Alert></div>}

      <FlowLayout
        aside={
          <SummaryCard
            title={quote?.packageTitle ?? pkg?.title ?? "Loading…"}
            meta={pkg && quote ? <>{Number(pkg.duration)} {pkg.durationType.toLowerCase()}{pkg.facts.destination ? ` · ${pkg.facts.destination}` : ""}</> : null}
            footer={
              <>
                {travellerProblem && <p role="alert" className="flex items-start gap-2 text-xs text-red-700"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{travellerProblem}</p>}
                <Btn className="w-full py-2.5" onClick={submit} loading={busy} disabled={!quote || (!canInstant && !mustRequest)}>
                  {requestMode ? "Submit request" : dueLater > 0 ? "Confirm booking" : quote ? `Confirm & pay ${formatLabelledMoney(quote.netPayable, cur)}` : "Confirm booking"}
                </Btn>
                <p className="text-center text-xs text-neutral-500">
                  {requestMode ? "Nothing is charged until our team approves the request." : "Seats are reserved and your wallet is charged when you confirm."}
                </p>
              </>
            }
          >
            {!quote ? (
              quoteA.pending ? <SummarySkeleton /> : <p className="text-sm text-neutral-500">We couldn&apos;t price this departure. Go back and pick another date.</p>
            ) : (
              <>
                <SummaryRows>
                  <SummaryRow icon={CalendarDays} label="Travel dates" value={<>{formatDate(quote.travelDate)}{pkg && /day/i.test(pkg.durationType) && Number(pkg.duration) > 1 ? <span className="block text-xs font-normal text-neutral-500">to {formatDate(tripEndDate(quote.travelDate, pkg.duration, pkg.durationType))}</span> : null}</>} />
                  <SummaryRow icon={Users} label="Travellers" value={quote.paxCount} />
                  {quote.cutoffAt && <SummaryRow icon={Clock} label="Book by" value={formatBookBy(quote.cutoffAt)} />}
                </SummaryRows>
                <SummaryRows>
                  <SummaryRow label={`${formatLabelledMoney(quote.unitPrice, cur)} × ${quote.paxCount}`} value={formatLabelledMoney(quote.netPayable, cur)} />
                  <SummaryRow strong label="Total (net)" value={formatLabelledMoney(quote.netPayable, cur)} />
                </SummaryRows>
                <p className="-mt-2 text-xs text-neutral-500">{priceSourceLabel(quote)} · charged in {cur}</p>
                {!requestMode && wallet && (
                  <div className="rounded-xl bg-neutral-50 p-3 ring-1 ring-inset ring-(--b2b-hairline)">
                    <SummaryRows>
                      <SummaryRow icon={Wallet} label="Paid from wallet now" value={formatLabelledMoney(fromWallet, cur)} tone="good" />
                      {dueLater > 0 && <SummaryRow label="Added to amount due" value={formatLabelledMoney(dueLater, cur)} tone="warn" />}
                    </SummaryRows>
                  </div>
                )}
                {(shownBlockers.length > 0 || quote.warnings.length > 0) && (
                  <ul className="space-y-1.5">
                    {shownBlockers.map((b) => <li key={b.code} className="flex items-start gap-2 text-xs text-red-700"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{b.message}</li>)}
                    {quote.warnings.map((w) => <li key={w.code} className="flex items-start gap-2 text-xs text-amber-800"><Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{w.message}</li>)}
                  </ul>
                )}
              </>
            )}
          </SummaryCard>
        }
      >
        <FlowSection
          step={1}
          title="Traveller details"
          description={`Enter details for all ${pax} ${pax === 1 ? "traveller" : "travellers"}. The lead traveller is the main contact for this booking.`}
          action={<span className={cn("rounded-full px-2.5 py-1 text-xs font-medium tabular-nums", completeCount === pax ? "bg-green-100 text-green-800" : "bg-neutral-100 text-neutral-600")}>{completeCount} / {pax} complete</span>}
        >
          <TravellerFields travellers={rows} onChange={setTravellers} disabled={busy} errors={tried ? errors : undefined} />
        </FlowSection>

        {quote && (canInstant || mustRequest) && (
          <FlowSection step={2} title="Booking type">
            {mustRequest && <div className="mb-4"><Alert variant="warning" title="Not enough seats for an instant booking">You can still send it as an on-request booking. Our team will try to make room and confirm.</Alert></div>}
            <div role="radiogroup" aria-label="Booking type" className="grid gap-3 sm:grid-cols-2">
              <TypeOption
                selected={!requestMode} disabled={!canInstant} onSelect={() => setAsRequest(false)} icon={Zap}
                title="Instant booking" text={canInstant ? "Confirmed now. Seats are reserved and the wallet is charged." : "Not available for this departure."}
              />
              <TypeOption
                selected={requestMode} onSelect={() => setAsRequest(true)} icon={Clock}
                title="On request" text="Our team reviews it first. Nothing is charged until it's approved."
              />
            </div>
            {requestMode && <div className="mt-4"><Textarea label="Special requests (optional)" placeholder="Room sharing, dietary needs, pickup point…" value={note} disabled={busy} onChange={(e) => setNote(e.target.value)} /></div>}
          </FlowSection>
        )}

        <FlowSection step={quote && (canInstant || mustRequest) ? 3 : 2} title="Payment" description="Bookings are paid from your agency's prepaid wallet.">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--b2b-accent)/40 bg-(--b2b-accent)/5 p-4">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-lg bg-white text-(--b2b-accent) ring-1 ring-(--b2b-accent)/20"><Wallet className="size-5" /></span>
              <div>
                <p className="text-sm font-semibold text-neutral-900">Agency wallet</p>
                <p className="text-xs text-neutral-600">{wallet ? <>Balance <span className="font-medium tabular-nums text-neutral-900">{formatLabelledMoney(wallet.walletBalance, wallet.currency)}</span></> : "Loading balance…"}</p>
              </div>
            </div>
            <Link href="/b2b/wallet" className="rounded-lg border border-(--b2b-hairline) bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50">Add funds</Link>
          </div>
          {quote && !requestMode && dueLater > 0 && (
            <p className="mt-3 text-xs text-amber-800">
              Your balance doesn&apos;t cover the full amount. {fromWallet > 0 ? `${formatLabelledMoney(fromWallet, cur)} is paid now and ` : ""}{formatLabelledMoney(dueLater, cur)} is added to your amount due. You can still confirm and pay the rest later.
            </p>
          )}
          {requestMode && <p className="mt-3 text-xs text-neutral-500">Once approved, the wallet pays what it can and any remainder is added to your amount due.</p>}
        </FlowSection>
      </FlowLayout>
    </>
  );
}

function TypeOption({ selected, disabled, onSelect, icon: Icon, title, text }: { selected: boolean; disabled?: boolean; onSelect: () => void; icon: React.ComponentType<{ className?: string }>; title: string; text: string }) {
  return (
    <button
      type="button" role="radio" aria-checked={selected} disabled={disabled} onClick={onSelect}
      className={cn("flex items-start gap-3 rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50", selected ? "border-(--b2b-accent) bg-(--b2b-accent)/5 ring-1 ring-(--b2b-accent)" : "border-(--b2b-hairline) hover:bg-neutral-50")}
    >
      <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", selected ? "bg-(--b2b-accent) text-white" : "bg-neutral-100 text-neutral-600")}><Icon className="size-4" /></span>
      <span><span className="block text-sm font-semibold text-neutral-900">{title}</span><span className="mt-0.5 block text-xs text-neutral-600">{text}</span></span>
    </button>
  );
}

function SummarySkeleton() {
  return <div aria-busy="true" className="space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-4 animate-pulse rounded bg-neutral-100" />)}</div>;
}
