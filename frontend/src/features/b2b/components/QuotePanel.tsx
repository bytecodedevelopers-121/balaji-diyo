"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CalendarDays, Info, Users } from "lucide-react";
import { portal, useAction } from "../lib/api";
import { conversionNote, formatBookBy, formatDate, formatLabelledMoney, isPriceMissing, isRateUnavailable, priceSourceLabel } from "../lib/format";
import { Select, Spinner } from "./ui";
import { useCanBook } from "./session";
import { PaxStepper } from "./BookingFlow";
import { cn } from "@/lib/utils";
import type { CatalogDeparture, CatalogPackageDetail, Quote } from "../types";

const MAX_PAX = 500;

/**
 * Sticky booking sidebar: the agency's price, departure + traveller pickers, a live server-priced quote and the way on to checkout.
 * The selected departure is controlled by the page so the departures list can pick one too.
 */
export function QuotePanel({ pkg, departureId, onDepartureChange }: { pkg: CatalogPackageDetail; departureId: string; onDepartureChange: (id: string) => void }) {
  const canBook = useCanBook();
  const quoteA = useAction((body: Record<string, unknown>) => portal.send<Quote>("POST", "pricing/quote", body));
  const [pax, setPax] = useState(2);
  const [paxText, setPaxText] = useState("2");
  const [result, setResult] = useState<{ key: string; quote: Quote } | null>(null);
  const reqId = useRef(0);

  const validPax = Number.isInteger(pax) && pax >= 1 && pax <= MAX_PAX;
  const departures = pkg.departures;
  const selected = departures.find((d) => d.id === departureId);
  // A quote only counts for the inputs it was priced for, so stale ones disappear as soon as the inputs change.
  const key = `${departureId}:${pax}`;
  const quote = result?.key === key ? result.quote : null;

  // Re-quote (debounced) whenever the departure or traveller count changes; ignore responses that arrive out of order.
  const { run } = quoteA;
  useEffect(() => {
    if (!departureId || !validPax) return;
    const id = ++reqId.current;
    const t = setTimeout(async () => {
      const q = await run({ packageId: pkg.id, departureId, paxCount: pax });
      if (q && id === reqId.current) setResult({ key: `${departureId}:${pax}`, quote: q });
    }, 350);
    return () => clearTimeout(t);
  }, [run, pkg.id, departureId, pax, validPax]);

  const checkoutHref = `/b2b/checkout?${new URLSearchParams({ packageId: pkg.id, departureId, pax: String(pax) })}`;
  const cur = quote?.currency ?? pkg.rate.currency;

  return (
    <div className="overflow-hidden rounded-2xl border border-(--b2b-hairline) bg-white shadow-(--b2b-shadow)">
      <PriceHeader pkg={pkg} />

      {departures.length === 0 ? (
        <div className="space-y-3 p-5 text-sm">
          <p className="text-neutral-600">No scheduled departures are open right now.</p>
          {canBook && <CustomLink packageId={pkg.id} primary />}
        </div>
      ) : (
        <div className="space-y-4 p-5">
          <Select
            label="Departure date"
            value={departureId}
            options={departures.map((d) => ({ value: d.id, label: `${formatDate(d.departureDate)}${d.bookable ? "" : " — unavailable"}` }))}
            onChange={(e) => onDepartureChange(e.target.value)}
          />
          {selected && <DepartureMeta d={selected} />}

          <div>
            <label htmlFor="pax" className="mb-1.5 block text-sm font-medium text-neutral-700">Travellers</label>
            <PaxStepper id="pax" value={pax} text={paxText} onText={setPaxText} onChange={setPax} max={MAX_PAX} />
          </div>

          <div aria-live="polite" className="rounded-xl bg-neutral-50 p-4 ring-1 ring-inset ring-(--b2b-hairline)">
            {quoteA.error ? (
              <p className="flex items-start gap-2 text-sm text-red-700"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{quoteA.error}</p>
            ) : !quote ? (
              <div className="flex items-center gap-2 text-sm text-neutral-500">{validPax && departureId ? <><Spinner className="size-4" /> Calculating price…</> : "Choose a date and travellers to see your price."}</div>
            ) : (
              <>
                <dl className="space-y-1.5 text-sm">
                  <div className="flex justify-between gap-4"><dt className="text-neutral-600">{formatLabelledMoney(quote.unitPrice, cur)} × {quote.paxCount} {quote.paxCount === 1 ? "traveller" : "travellers"}</dt><dd className="tabular-nums text-neutral-900">{formatLabelledMoney(quote.netPayable, cur)}</dd></div>
                  <div className="flex items-baseline justify-between gap-4 border-t border-(--b2b-hairline) pt-2"><dt className="font-medium text-neutral-900">Total you pay</dt><dd className="text-lg font-semibold tabular-nums text-neutral-900">{formatLabelledMoney(quote.netPayable, cur)}</dd></div>
                </dl>
                <p className="mt-2 text-xs text-neutral-500">{priceSourceLabel(quote)} · net, charged to your {cur} wallet</p>
                {(quote.reasons.length > 0 || quote.warnings.length > 0) && (
                  <ul className="mt-3 space-y-1.5">
                    {quote.reasons.map((r) => <li key={r.code} className="flex items-start gap-2 text-xs text-red-700"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{r.message}</li>)}
                    {quote.warnings.map((w) => <li key={w.code} className="flex items-start gap-2 text-xs text-amber-800"><Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{w.message}</li>)}
                  </ul>
                )}
              </>
            )}
          </div>

          {canBook ? (
            <div className="space-y-2">
              {quote ? (
                <Link href={checkoutHref} className="flex w-full items-center justify-center rounded-[10px] bg-(--b2b-accent) px-4 py-2.5 text-sm font-semibold text-white shadow-(--b2b-shadow) transition-colors hover:bg-(--b2b-accent-strong)">
                  {quote.eligible ? "Continue to booking" : "Request booking"}
                </Link>
              ) : (
                <span aria-disabled="true" className="flex w-full cursor-not-allowed items-center justify-center rounded-[10px] bg-(--b2b-accent) px-4 py-2.5 text-sm font-semibold text-white opacity-50">Continue to booking</span>
              )}
              <CustomLink packageId={pkg.id} />
            </div>
          ) : (
            <p className="text-xs text-neutral-500">Your role can view prices but not make bookings. Ask your agency admin for booking access.</p>
          )}
        </div>
      )}
    </div>
  );
}

/** The agency's per-person price for this package, or why there isn't one. */
function PriceHeader({ pkg }: { pkg: CatalogPackageDetail }) {
  const r = pkg.rate;
  const others = pkg.agentPrices.filter((a) => a.currency !== pkg.settlementCurrency);
  return (
    <div className="border-b border-(--b2b-hairline) bg-linear-to-b from-neutral-50 to-white px-5 py-4">
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Your net price</p>
      {isPriceMissing(r) ? (
        <p className="mt-1 text-sm text-amber-800">No agency price is set for you yet — contact us before booking.</p>
      ) : isRateUnavailable(r) ? (
        <p className="mt-1 text-sm text-amber-800">The live {pkg.settlementCurrency} exchange rate can&apos;t be loaded right now. Try again shortly.</p>
      ) : (
        <>
          <p className="mt-1"><span className="text-2xl font-semibold tracking-tight tabular-nums text-neutral-900">{formatLabelledMoney(r.unitPrice, r.currency)}</span><span className="text-sm text-neutral-500"> / person</span></p>
          <p className="mt-0.5 text-xs text-neutral-500">
            {priceSourceLabel(r)}
            {conversionNote(r) && <> · from {conversionNote(r)} (NRB rate, fixed at booking)</>}
          </p>
        </>
      )}
      {others.length > 0 && <p className="mt-1 text-xs tabular-nums text-neutral-400">≈ {others.map((a) => formatLabelledMoney(a.price, a.currency)).join(" · ")}</p>}
    </div>
  );
}

function DepartureMeta({ d }: { d: CatalogDeparture }) {
  const seats = d.availability.available;
  return (
    <div className="-mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600">
      <span className={cn("inline-flex items-center gap-1", !d.bookable && "text-neutral-400")}><CalendarDays className="size-3.5" aria-hidden="true" />{d.bookable ? (d.cutoffAt ? `Book by ${formatBookBy(d.cutoffAt)}` : "Open for booking") : "Not bookable"}</span>
      <span className={cn("inline-flex items-center gap-1", seats !== null && seats <= 5 && "font-medium text-amber-700")}>
        <Users className="size-3.5" aria-hidden="true" />{seats === null ? "Seats on request" : `${seats} ${seats === 1 ? "seat" : "seats"} left`}{d.availability.source === "ALLOTMENT" && " (your allotment)"}
      </span>
    </div>
  );
}

function CustomLink({ packageId, primary }: { packageId: string; primary?: boolean }) {
  return (
    <Link href={`/b2b/custom-booking?packageId=${packageId}`} className={cn("flex w-full items-center justify-center rounded-[10px] px-4 py-2.5 text-sm font-medium transition-colors", primary ? "bg-(--b2b-accent) text-white hover:bg-(--b2b-accent-strong)" : "border border-(--b2b-hairline) bg-white text-neutral-800 hover:bg-neutral-50")}>
      Request custom dates
    </Link>
  );
}
