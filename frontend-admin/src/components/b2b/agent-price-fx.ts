import type { FxRates } from "@/services/b2b.service";

export type FxCurrency = "NPR" | "INR";
export const FX_CURRENCIES: FxCurrency[] = ["NPR", "INR"];
export const FX_PREFIX: Record<FxCurrency, string> = { NPR: "Rs", INR: "₹" };
/** Same shape the API validates: non-negative, at most 2 decimals. */
export const USD_MONEY = /^\d{1,10}(\.\d{1,2})?$/;

/**
 * Preview of a USD price in NPR / INR, rounded to whole rupees half up, which is how the server converts
 * at quote and booking time. Null when the input isn't a valid amount or there is no rate.
 */
export function previewConversion(usd: string, currency: FxCurrency, fx: FxRates | null): number | null {
  const t = usd.trim();
  if (!fx || t === "" || !USD_MONEY.test(t)) return null;
  // toFixed first so float noise (6664.4999…) doesn't flip a .5 the wrong way.
  return Math.round(Number((Number(t) * fx.rates[currency]).toFixed(6)));
}

export const formatRupees = (n: number, currency: FxCurrency) => `${FX_PREFIX[currency]} ${n.toLocaleString("en-IN")}`;
