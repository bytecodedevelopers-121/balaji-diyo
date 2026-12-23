import { ApiError } from '../common/exceptions/api-error';

// Live USD→NPR and USD→INR from Nepal Rastra Bank's published forex rates
// (free, official, no API key). NRB quotes every currency against NPR, so:
//   USD→NPR = NRB USD "sell" (what we pay the bank to buy USD)
//   USD→INR = USD "sell" ÷ INR "buy" per rupee (we receive INR, sell it for NPR, buy USD)
// Both sides are the bank's less favourable side for us, so converted prices never undercut the USD price.
// Rates are cached for an hour and the last good set is kept as a fallback if a later fetch fails.
const NRB_URL = 'https://www.nrb.org.np/api/forex/v1/rates';
const CACHE_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 10000;
// A cached rate older than this isn't trusted as the fallback any more.
const MAX_STALE_MS = 3 * 24 * 60 * 60 * 1000;
// Rates are stored with 4 decimals (Payment.exchangeRate, Booking.exchangeRate).
const RATE_DP = 4;

export type FxCurrency = 'NPR' | 'INR';

export interface UsdRates {
  /** 1 USD in each currency. */
  rates: Record<FxCurrency, number>;
  /** The NRB publication day the rates come from (YYYY-MM-DD). */
  publishedOn: string;
  fetchedAt: Date;
  source: 'NRB';
}

interface NrbRate { currency?: { iso3?: string; unit?: number }; buy?: string; sell?: string }
interface NrbResponse {
  data?: { payload?: Array<{ date?: string; rates?: NrbRate[] }> };
}

let cached: UsdRates | null = null;

const isoDate = (d: Date): string => d.toISOString().slice(0, 10);
const roundRate = (n: number): number => Number(n.toFixed(RATE_DP));

/** NPR for ONE unit of the currency on the given side (NRB quotes INR per 100, USD per 1). */
function perUnit(rates: NrbRate[], iso3: string, side: 'buy' | 'sell'): number | null {
  const r = rates.find((x) => x.currency?.iso3 === iso3);
  const v = Number(r?.[side]) / (r?.currency?.unit ?? 1);
  return Number.isFinite(v) && v > 0 ? v : null;
}

// One day per request: NRB intermittently drops multi-day range queries,
// but single-day ones are reliable. Starts at today and steps back for a
// day with no published rates yet (early morning, holidays).
async function fetchDayRates(day: Date): Promise<Omit<UsdRates, 'fetchedAt'> | null> {
  const date = isoDate(day);
  const res = await fetch(`${NRB_URL}?page=1&per_page=1&from=${date}&to=${date}`, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`NRB responded ${res.status}`);

  const body = (await res.json()) as NrbResponse;
  const day0 = body.data?.payload?.[0];
  const rates = day0?.rates ?? [];
  const usdSell = perUnit(rates, 'USD', 'sell');
  const inrBuy = perUnit(rates, 'INR', 'buy');
  if (!usdSell || !inrBuy) return null;
  return {
    rates: { NPR: roundRate(usdSell), INR: roundRate(usdSell / inrBuy) },
    publishedOn: day0?.date ?? date,
    source: 'NRB',
  };
}

async function fetchRates(): Promise<Omit<UsdRates, 'fetchedAt'>> {
  for (let back = 0; back < 4; back++) {
    const r = await fetchDayRates(new Date(Date.now() - back * 24 * 60 * 60 * 1000));
    if (r) return r;
  }
  throw new Error('NRB has no recent USD/INR rates');
}

/** Current USD→NPR and USD→INR rates. Throws 503 when NRB is down and no recent cached set exists. */
export async function getUsdRates(): Promise<UsdRates> {
  const now = Date.now();
  if (cached && now - cached.fetchedAt.getTime() < CACHE_MS) return cached;

  try {
    cached = { ...(await fetchRates()), fetchedAt: new Date(now) };
    return cached;
  } catch (err) {
    console.error('getUsdRates: NRB fetch failed', err);
    if (cached && now - cached.fetchedAt.getTime() < MAX_STALE_MS) return cached;
    throw new ApiError(503, 'Exchange rate is unavailable right now, please try again shortly');
  }
}

/** Like getUsdRates, but null instead of throwing — for read-only views that can still render without rates. */
export async function tryGetUsdRates(): Promise<UsdRates | null> {
  try {
    return await getUsdRates();
  } catch {
    return null;
  }
}

export async function getUsdToNprRate(): Promise<number> {
  return (await getUsdRates()).rates.NPR;
}
