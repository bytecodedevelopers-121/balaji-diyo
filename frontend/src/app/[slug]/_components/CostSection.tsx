"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { PackageDetail } from "../data";
import { parseGroupSizeRange, pricePerPersonForAdults } from "./booking-helpers";
import { useBookingFlow } from "./booking-flow-context";
import { UsersIcon } from "./icons";

const MAX_TRAVELLERS = 30;

/**
 * "Cost" — the group-size price table plus a traveller counter: pick how many
 * people are coming and the matching row lights up, with the price per person,
 * the total and a "Book" button that opens the booking form already set to
 * that many travellers. Prices come from the same `pricePerPersonForAdults()`
 * the sidebar and checkout use, so the numbers always agree. Add-ons are still
 * chosen only in the booking form.
 */
export function CostSection({ trip }: { trip: PackageDetail }) {
  const { openBooking } = useBookingFlow();
  const [travellers, setTravellers] = useState(1);

  const perPerson = pricePerPersonForAdults(trip, travellers);
  const total = perPerson * travellers;
  const activeTier = trip.costTiers.find((tier) => matchesTier(tier.groupSize, travellers)) ?? (trip.costTiers.length > 0 && travellers > 1 ? trip.costTiers.at(-1) : undefined);
  const basePrice = pricePerPersonForAdults(trip, 1);
  const saving = basePrice > perPerson ? (basePrice - perPerson) * travellers : 0;

  return (
    <section className="rounded-2xl border border-[#f4dd9a] bg-white p-4 shadow-card-strong sm:p-8">
      <h2 className="font-poppins text-raleway-3xl font-medium text-brand-neutral-1000">Cost</h2>

      {/* Traveller counter + live price */}
      <div className="mt-4 flex flex-col gap-4 rounded-2xl bg-[#fdf3d6] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <p className="flex items-center gap-2 font-poppins text-body-l font-medium text-logo-navy">
            <UsersIcon className="size-5" />
            How many travellers?
          </p>
          <div className="mt-2 inline-flex items-center rounded-pill border border-[#c8962e] bg-white">
            <button
              type="button"
              aria-label="One traveller fewer"
              disabled={travellers <= 1}
              onClick={() => setTravellers((n) => Math.max(1, n - 1))}
              className="grid size-10 place-items-center rounded-full text-[#9a6f17] transition-colors hover:bg-[#fdf3d6] disabled:opacity-40"
            >
              <Minus className="size-4" aria-hidden />
            </button>
            <output aria-live="polite" className="min-w-16 text-center font-poppins text-[18px] font-semibold text-brand-neutral-900">
              {travellers}
            </output>
            <button
              type="button"
              aria-label="One traveller more"
              disabled={travellers >= MAX_TRAVELLERS}
              onClick={() => setTravellers((n) => Math.min(MAX_TRAVELLERS, n + 1))}
              className="grid size-10 place-items-center rounded-full text-[#9a6f17] transition-colors hover:bg-[#fdf3d6] disabled:opacity-40"
            >
              <Plus className="size-4" aria-hidden />
            </button>
          </div>
        </div>

        <div className="sm:text-right" aria-live="polite">
          <p className="text-[14px] text-brand-neutral-700">
            US${perPerson.toLocaleString()} per person
            {saving > 0 ? <span className="ml-2 rounded-pill bg-[#2f855a] px-2 py-0.5 text-[12px] font-semibold text-white">Group saving US${saving.toLocaleString()}</span> : null}
          </p>
          <p className="font-poppins text-[28px] leading-tight font-bold text-brand-neutral-1000">
            US${total.toLocaleString()} <span className="text-[14px] font-medium text-brand-neutral-700">total</span>
          </p>
          <button
            type="button"
            onClick={() => openBooking({ adults: travellers })}
            className="mt-2 w-full rounded-pill bg-[#c8962e] px-5 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#b5841f] sm:w-auto"
          >
            Book for {travellers} {travellers === 1 ? "traveller" : "travellers"}
          </button>
        </div>
      </div>

      <p className="mt-6 font-poppins text-body-l font-medium text-logo-navy">Group Price Breakdown</p>
      <div className="mt-3 overflow-hidden rounded-2xl border border-[#f9af6c]">
        <div className="grid grid-cols-2 gap-3 bg-[#fcd4b1] px-5 py-4 font-poppins text-body-l font-medium text-brand-neutral-1000">
          <span>Group Size</span>
          <span>Price Per Person</span>
        </div>
        {trip.costTiers.map((tier) => {
          const active = tier === activeTier;
          return (
            <button
              key={tier.groupSize}
              type="button"
              onClick={() => setTravellers(firstOfTier(tier.groupSize))}
              aria-pressed={active}
              className={`grid w-full grid-cols-2 gap-3 border-t border-[#f9af6c] px-5 py-4 text-left font-poppins text-body-l font-medium transition-colors ${
                active ? "bg-[#fff3e4] text-[#9a5b12]" : "text-brand-neutral-900 hover:bg-[#fffaf0]"
              }`}
            >
              <span className="flex items-center gap-2">
                {active ? <span aria-hidden="true" className="size-2 rounded-full bg-[#c8962e]" /> : null}
                {tier.groupSize}
              </span>
              <span>${tier.pricePerPerson.toLocaleString()}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function matchesTier(groupSize: string, travellers: number): boolean {
  const [min, max] = parseGroupSizeRange(groupSize);
  return travellers >= min && travellers <= max;
}

function firstOfTier(groupSize: string): number {
  return Math.min(MAX_TRAVELLERS, Math.max(1, parseGroupSizeRange(groupSize)[0]));
}
