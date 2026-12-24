import type { UsdRates } from '../../lib/exchange-rate';
import { BASE_CATALOG_CURRENCY, Dec, round2 } from './b2b-money';

export const AGENT_PRICE_CURRENCIES = ['USD', 'NPR', 'INR'] as const;
export type AgentPriceCurrency = (typeof AGENT_PRICE_CURRENCIES)[number];

export interface ConvertedPrice {
  currency: AgentPriceCurrency;
  price: Dec;
  /** USD→currency rate applied; null for USD (no conversion). */
  rate: Dec | null;
}

/**
 * A USD price in `currency`. USD stays as is (2 dp); NPR / INR use the NRB rate and are rounded to whole
 * rupees (half up), matching how PACO charges NPR. Null when the currency needs a rate and none is available.
 */
export const convertUsd = (usd: Dec, currency: string, fx: UsdRates | null): ConvertedPrice | null => {
  if (currency === BASE_CATALOG_CURRENCY) return { currency: 'USD', price: round2(usd), rate: null };
  if ((currency !== 'NPR' && currency !== 'INR') || !fx) return null;
  const rate = new Dec(fx.rates[currency]);
  return { currency, price: usd.times(rate).toDecimalPlaces(0, Dec.ROUND_HALF_UP), rate };
};

/** The USD price and its NPR / INR equivalents (those without a rate are left out). */
export const priceInAllCurrencies = (usd: Dec, fx: UsdRates | null): ConvertedPrice[] =>
  AGENT_PRICE_CURRENCIES.map((c) => convertUsd(usd, c, fx)).filter((p): p is ConvertedPrice => p !== null);

/** Rate metadata for API responses so a UI can say which rate it shows. */
export const fxView = (fx: UsdRates | null) =>
  fx ? { base: 'USD' as const, rates: fx.rates, publishedOn: fx.publishedOn, fetchedAt: fx.fetchedAt, source: fx.source } : null;

/**
 * `fx` with `currency`'s rate replaced by a booking's recorded rate, so re-pricing an existing booking
 * (amendments) uses the rate it was booked at. Unchanged when the booking recorded no rate.
 */
export const withFrozenRate = (fx: UsdRates | null, currency: string | null, rate: { toString(): string } | null): UsdRates | null => {
  if (!rate || (currency !== 'NPR' && currency !== 'INR')) return fx;
  const frozen = Number(rate.toString());
  return {
    rates: { NPR: fx?.rates.NPR ?? frozen, INR: fx?.rates.INR ?? frozen, [currency]: frozen },
    publishedOn: fx?.publishedOn ?? '',
    fetchedAt: fx?.fetchedAt ?? new Date(0),
    source: 'NRB',
  };
};
