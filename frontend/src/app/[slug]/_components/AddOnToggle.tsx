"use client";

import { Check, Plus } from "lucide-react";
import { useBookingFlow } from "./booking-flow-context";

/** "Add" button beside an add-on's price; the choice is added to the trip total in the Start Booking card and sent with the enquiry. */
export function AddOnToggle({ label }: { label: string }) {
  const { selectedAddOns, toggleAddOn } = useBookingFlow();
  const on = selectedAddOns.includes(label);
  return (
    <button
      type="button"
      onClick={() => toggleAddOn(label)}
      aria-pressed={on}
      className={`ml-3 inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[13px] font-semibold transition-colors ${
        on ? "border-primary-500 bg-primary-500 text-white" : "border-primary-500 bg-white text-primary-500 hover:bg-primary-50"
      }`}
    >
      {on ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
      {on ? "Added" : "Add"}
    </button>
  );
}
