"use client";

import Link from "next/link";
import { useState } from "react";
import { portal, useAction } from "../lib/api";
import { formatDate, formatMoney } from "../lib/format";
import { Alert, Btn, Card, Countdown, Input, Select, useNow } from "./ui";
import { useCanBook } from "./session";
import type { CatalogDeparture, Hold, MarkupMode, Quote } from "../types";

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div className="flex justify-between gap-4 py-1 text-sm"><dt className="text-neutral-600">{label}</dt><dd className={strong ? "font-semibold text-neutral-900" : "text-neutral-900"}>{value}</dd></div>;
}

/** Server-priced quote calculator, plus the timed seat hold for the chosen departure. */
export function QuoteHoldPanel({ packageId, departures }: { packageId: string; departures: CatalogDeparture[] }) {
  const canBook = useCanBook();
  const now = useNow(1000);
  const quoteA = useAction((body: Record<string, unknown>) => portal.send<Quote>("POST", "pricing/quote", body));
  const holdA = useAction((body: { departureId: string; seatsHeld: number }) => portal.send<Hold>("POST", "inventory/holds", body), { success: "Seats held" });
  const releaseA = useAction((id: string) => portal.send<Hold>("POST", `inventory/holds/${id}/release`), { success: "Seat hold released" });

  const [departureId, setDepartureId] = useState((departures.find((d) => d.bookable) ?? departures[0])?.id ?? "");
  const [pax, setPax] = useState("2");
  const [markup, setMarkup] = useState("");
  const [mode, setMode] = useState<MarkupMode>("TOTAL");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [hold, setHold] = useState<Hold | null>(null);

  const paxCount = Number(pax);
  const validPax = Number.isInteger(paxCount) && paxCount >= 1 && paxCount <= 500;
  const markupOk = markup === "" || (Number(markup) >= 0 && /^\d+(\.\d{1,2})?$/.test(markup));
  const reset = () => setQuote(null);

  const getQuote = async () => {
    reset();
    const q = await quoteA.run({ packageId, departureId, paxCount, ...(markup !== "" ? { agentMarkup: Number(markup), agentMarkupMode: mode } : {}) });
    if (q) setQuote(q);
  };
  const holdActive = !!hold && new Date(hold.expiresAt).getTime() > now;
  const cur = quote?.currency ?? "USD";
  const checkoutQuery = new URLSearchParams({ packageId, departureId, pax: String(paxCount), ...(markup !== "" ? { markup, mode } : {}) }).toString();
  const error = quoteA.error ?? holdA.error ?? releaseA.error;

  return (
    <Card>
      <h2 className="mb-3 font-semibold text-neutral-900">Quote &amp; seat hold</h2>
      {error && <div className="mb-3"><Alert variant="error" onClose={() => { quoteA.clearError(); holdA.clearError(); releaseA.clearError(); }}>{error}</Alert></div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="Departure" value={departureId} options={departures.map((d) => ({ value: d.id, label: `${formatDate(d.departureDate)}${d.bookable ? "" : " (not bookable)"}` }))} onChange={(e) => { setDepartureId(e.target.value); reset(); }} />
        <Input label="Travellers" type="number" min={1} value={pax} onChange={(e) => { setPax(e.target.value); reset(); }} error={validPax ? undefined : "Enter 1–500"} />
        <Input label="Your markup (optional)" type="number" min={0} step="0.01" value={markup} onChange={(e) => { setMarkup(e.target.value); reset(); }} error={markupOk ? undefined : "Up to 2 decimals"} />
        <Select label="Markup applies" value={mode} options={[{ value: "TOTAL", label: "To the whole booking" }, { value: "PER_PAX", label: "Per traveller" }]} onChange={(e) => { setMode(e.target.value as MarkupMode); reset(); }} />
      </div>
      <div className="mt-3"><Btn onClick={getQuote} loading={quoteA.pending} disabled={!validPax || !markupOk || !departureId}>Calculate quote</Btn></div>

      {quote && (
        <div className="mt-4 rounded-xl border border-neutral-200 p-4">
          {quote.reasons.map((r) => <div key={r.code} className="mb-2"><Alert variant="error">{r.message}</Alert></div>)}
          {quote.warnings.map((w) => <div key={w.code} className="mb-2"><Alert variant="info">{w.message}</Alert></div>)}
          <dl className="divide-y divide-neutral-100">
            <Row label={quote.rateType === "NET" ? "Net rate per person" : "List price per person"} value={formatMoney(quote.unitPrice, cur)} />
            <Row label={`${quote.rateType === "NET" ? "Net" : "List"} total (${quote.paxCount} pax)`} value={formatMoney(quote.grossAmount, cur)} />
            {quote.rateType === "COMMISSIONABLE" && <Row label={`Your commission (${Number(quote.commissionPct ?? 0)}%)`} value={`− ${formatMoney(quote.commissionAmount, cur)}`} />}
            <Row label="You pay us" value={formatMoney(quote.netPayable, cur)} strong />
            {Number(quote.agentMarkup) > 0 && <Row label="Your markup" value={`+ ${formatMoney(quote.agentMarkup, cur)}`} />}
            <Row label="Your client sees" value={formatMoney(quote.clientDisplayAmount, cur)} strong />
          </dl>
          <p className="mt-2 text-xs text-neutral-500">
            Rate source: {quote.rateSource.replace(/_/g, " ").toLowerCase()}
            {quote.availability && quote.availability.available !== null && ` · ${quote.availability.available} seats available`}
            {quote.cutoffAt && ` · booking cut-off ${formatDate(quote.cutoffAt)}`}
          </p>
          {canBook && !holdActive && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Btn loading={holdA.pending} disabled={!quote.eligible} onClick={async () => { const h = await holdA.run({ departureId, seatsHeld: paxCount }); if (h) setHold(h); }}>Hold {quote.paxCount} seat{quote.paxCount > 1 ? "s" : ""}</Btn>
              <Link href={`/b2b/checkout?${checkoutQuery}`} className="inline-flex items-center rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50">{quote.eligible ? "Book now" : "Request booking"}</Link>
            </div>
          )}
        </div>
      )}

      {hold && (
        <div className={`mt-4 rounded-xl border p-4 ${holdActive ? "border-green-200 bg-green-50" : "border-neutral-200 bg-neutral-50"}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm"><p className="font-semibold text-neutral-900">{holdActive ? "Seats held" : "Seat hold expired"} — {hold.seatsHeld} seat{hold.seatsHeld > 1 ? "s" : ""}</p><p className="text-neutral-600">{hold.departure.package.title} · {formatDate(hold.departure.departureDate)}</p></div>
            <div className="flex items-center gap-3">
              <Countdown expiresAt={hold.expiresAt} />
              {holdActive && <Link href={`/b2b/checkout?holdId=${hold.id}${markup !== "" ? `&markup=${markup}&mode=${mode}` : ""}`} className="rounded-lg bg-(--b2b-accent) px-3 py-1.5 text-sm font-medium text-white hover:bg-(--b2b-accent-strong)">Checkout</Link>}
              {holdActive && <Btn variant="outline" size="sm" loading={releaseA.pending} onClick={async () => { if (await releaseA.run(hold.id)) setHold(null); }}>Release seat hold</Btn>}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
