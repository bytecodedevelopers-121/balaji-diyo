"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { PackageDetail } from "../data";
import { addOnCost, computeEndDate, parseGroupSizeRange, pricePerPersonForAdults, tripDurationDays } from "./booking-helpers";
import { DatePicker } from "./DatePicker";
import { useBookingFlow } from "./booking-flow-context";

type Mode = "fixed" | "custom";

function formatDate(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? iso
    : parsed.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

/**
 * "Start Booking" price estimator: pick a group departure or any date, set the
 * number of travellers and see the per-person price and total. The public site
 * takes enquiries only, so the button opens the enquiry form.
 */
export function StartBookingCard({ trip }: { trip: PackageDetail }) {
  const { openEnquiryWith, selectedAddOns } = useBookingFlow();
  const departures = trip.departures.filter((d) => d.status === "Available");
  const [mode, setMode] = useState<Mode>(departures.length > 0 ? "fixed" : "custom");
  const [departure, setDeparture] = useState(departures[0]?.startDate ?? "");
  const [date, setDate] = useState("");
  const [travellers, setTravellers] = useState(1);

  // A fixed departure can carry its own price; otherwise the group-size price applies.
  const departurePrice = mode === "fixed" ? (departures.find((d) => d.startDate === departure)?.price ?? 0) : 0;
  // Group-size price: the first price row whose range covers the traveller count (e.g. "per person (1 person)" for 1).
  const sizeRow = trip.priceRows?.find((r) => {
    const [min, max] = parseGroupSizeRange(r.groupSize);
    return travellers >= min && travellers <= max;
  });
  const perPerson = departurePrice > 0 ? departurePrice : (sizeRow?.price ?? pricePerPersonForAdults(trip, travellers));
  const row = departurePrice > 0 ? undefined : sizeRow;
  const chosenAddOns = trip.showPrice ? trip.addOns.filter((a) => selectedAddOns.includes(a.label)) : [];
  const addOnsTotal = chosenAddOns.reduce((sum, a) => sum + addOnCost(a, travellers), 0);
  const tripTotal = perPerson * travellers;
  const total = tripTotal + addOnsTotal;
  // A private-trip date that falls on a group departure: tell the traveller one is already running.
  const matchingDeparture = mode === "custom" && date ? departures.find((d) => date >= d.startDate && date <= d.endDate) : undefined;

  const tab = (key: Mode, label: string) => (
    <button
      type="button"
      onClick={() => {
        setMode(key);
        // "Fixed Departure" also jumps to the Trip Departures section.
        if (key === "fixed") document.getElementById("departures")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
      className={`flex-1 rounded-sm px-3 py-2 text-[13px] font-semibold transition-colors ${
        mode === key ? "bg-primary-500 text-white" : "text-primary-500"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="mt-4 rounded-sm border border-[#f4dd9a] bg-[#fdf7f2] p-4">
      <h3 className="text-[20px] leading-tight font-semibold text-brand-neutral-1000">Start Booking</h3>
      <div className="mt-3 border-t border-[#f4dd9a]" />

      <div className="mt-3 flex rounded-sm border border-[#f4dd9a] bg-white p-1">
        {departures.length > 0 ? tab("fixed", "Fixed Departure") : null}
        {tab("custom", "Private Trip")}
      </div>

      {mode === "fixed" ? (
        <label className="mt-3 block">
          <span className="text-[14px] font-semibold text-brand-neutral-1000">Group departure</span>
          <select
            value={departure}
            onChange={(e) => setDeparture(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[#d6dbe6] bg-white px-3 py-2 text-[14px] text-brand-neutral-900 shadow-sm"
          >
            {departures.map((d) => (
              <option key={d.startDate} value={d.startDate}>
                {formatDate(d.startDate)} – {formatDate(d.endDate)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div className="mt-3">
          <label htmlFor="start-booking-date" className="text-[14px] font-semibold text-brand-neutral-1000">
            Your start date
          </label>
          <DatePicker id="start-booking-date" value={date} onChange={setDate} departures={departures} />
          {matchingDeparture ? (
            <div role="status" className="mt-2 rounded-md border border-[#9ad5b3] bg-[#eefaf2] px-3 py-2 text-[13px] leading-snug text-[#1f6b43]">
              A group departure is available on this date ({formatDate(matchingDeparture.startDate)} – {formatDate(matchingDeparture.endDate)}).{" "}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => {
                  setDeparture(matchingDeparture.startDate);
                  setMode("fixed");
                }}
              >
                Join this departure
              </button>
            </div>
          ) : null}
        </div>
      )}

      <div className="mt-3 flex items-center gap-3">
        <div className="flex items-center rounded-lg bg-white px-1 py-1 shadow-sm">
          <button
            type="button"
            aria-label="Fewer travellers"
            disabled={travellers <= 1}
            onClick={() => setTravellers((n) => Math.max(1, n - 1))}
            className="flex size-8 items-center justify-center text-[#7a8599] disabled:opacity-40"
          >
            <Minus className="size-4" />
          </button>
          <span className="w-9 text-center text-[16px] font-semibold text-brand-neutral-1000">{travellers}</span>
          <button
            type="button"
            aria-label="More travellers"
            onClick={() => setTravellers((n) => Math.min(50, n + 1))}
            className="flex size-8 items-center justify-center text-brand-neutral-1000"
          >
            <Plus className="size-4" />
          </button>
        </div>
        <span className="text-[13px] text-brand-neutral-700">Traveller{travellers > 1 ? "s" : ""}</span>
        <div className="ml-auto text-right">
          {row?.listPrice ? (
            <span className="mr-1.5 text-[12px] text-brand-neutral-600 line-through">${row.listPrice.toLocaleString("en-US")}</span>
          ) : null}
          <span className="text-[16px] font-semibold text-primary-500">${perPerson.toLocaleString("en-US")}</span>
          <p className="text-[11px] text-brand-neutral-600">per person</p>
        </div>
      </div>

      {chosenAddOns.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-1 border-t border-[#f4dd9a] pt-3 text-[13px] text-brand-neutral-700">
          <li className="flex justify-between">
            <span>Trip price</span>
            <span>${tripTotal.toLocaleString("en-US")}</span>
          </li>
          {chosenAddOns.map((a) => (
            <li key={a.label} className="flex justify-between gap-3">
              <span>+ {a.label}</span>
              <span>${addOnCost(a, travellers).toLocaleString("en-US")}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-3 flex items-baseline justify-between border-t border-[#f4dd9a] pt-3">
        <span className="text-[14px] font-semibold text-brand-neutral-700">Total</span>
        <span className="text-[24px] leading-none font-semibold text-primary-500">${total.toLocaleString("en-US")}</span>
      </div>

      <button
        type="button"
        onClick={() => {
          const details: { label: string; value: string }[] = [];
          if (mode === "fixed" && departure) {
            const end = departures.find((d) => d.startDate === departure)?.endDate;
            details.push({ label: "Group departure", value: end ? `${formatDate(departure)} – ${formatDate(end)}` : formatDate(departure) });
          }
          else if (date) {
            // End date from the itinerary length (first day + number of itinerary days).
            const end = computeEndDate(date, tripDurationDays(trip));
            details.push({ label: "Private trip dates", value: `${formatDate(date)} – ${formatDate(end)}` });
          }
          if (chosenAddOns.length > 0) {
            details.push({ label: "Trip price", value: "$" + tripTotal.toLocaleString("en-US") });
            for (const a of chosenAddOns) details.push({ label: "Add-on", value: a.label + " – $" + addOnCost(a, travellers).toLocaleString("en-US") });
          }
          details.push({ label: "Total price", value: "$" + total.toLocaleString("en-US") });
          openEnquiryWith({ travellers, details });
        }}
        className="mt-3 w-full rounded-sm bg-primary-500 px-4 py-2.5 text-[14px] font-semibold text-white transition-opacity hover:opacity-90"
      >
        Enquire for these dates
      </button>
    </div>
  );
}
