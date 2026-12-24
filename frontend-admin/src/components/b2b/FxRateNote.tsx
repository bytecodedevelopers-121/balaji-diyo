import type { FxRates } from "@/services/b2b.service";

/** Which rate the NPR / INR figures use, or a warning when the bank's rates are unavailable. */
export function FxRateNote({ fx }: { fx: FxRates | null | undefined }) {
  if (fx === undefined) return null;
  if (fx === null) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
        Exchange rates are unavailable right now, so NPR and INR amounts can't be shown. USD prices still save. NPR and INR agencies can't book until the rate is back.
      </p>
    );
  }
  const day = new Date(`${fx.publishedOn}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <p className="text-[13px] text-slate-500">
      <span className="font-medium text-slate-700">1 USD = Rs {fx.rates.NPR.toFixed(2)} · ₹{fx.rates.INR.toFixed(2)}</span>{" "}
      (Nepal Rastra Bank, {day}). NPR and INR prices are converted from USD at the live rate and rounded to whole rupees. Each booking keeps the rate it was made at.
    </p>
  );
}
