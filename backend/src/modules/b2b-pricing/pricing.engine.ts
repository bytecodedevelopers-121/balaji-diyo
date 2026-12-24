import { BASE_CATALOG_CURRENCY, Dec, ZERO, round2 } from '../b2b-common/b2b-money';
import { convertUsd } from '../b2b-common/b2b-fx';
import type { BaseRateSource, DepartureData, PolicyIssue, PriceGroupData, RateInput, RateResult } from './pricing.types';

const HOUR_MS = 3_600_000;
const NON_BOOKABLE_STATUSES = new Set(['closed', 'cancelled', 'canceled', 'sold out', 'sold_out', 'soldout', 'full']);

export const isDepartureBookable = (d: DepartureData, now: Date): boolean =>
  d.departureDate.getTime() > now.getTime() && !NON_BOOKABLE_STATUSES.has(d.departureStatus.trim().toLowerCase());

export interface PolicyEvaluation {
  reasons: PolicyIssue[];
  cutoffAt: Date | null;
  cutoffHours: number | null;
}

/** Departure policy shared by quotes and bookings: party size, bookable status, cut-off (from the departure). */
export const evaluatePolicy = (p: { departure: DepartureData | null; travelDate: Date; paxCount: number; now: Date }): PolicyEvaluation => {
  const reasons: PolicyIssue[] = [];
  const { departure } = p;

  if (!Number.isInteger(p.paxCount) || p.paxCount < 1) {
    reasons.push({ code: 'INVALID_PAX', message: 'paxCount must be at least 1' });
  }
  if (departure && !isDepartureBookable(departure, p.now)) {
    reasons.push({ code: 'DEPARTURE_NOT_BOOKABLE', message: 'This departure is closed or has already left' });
  }

  const cutoffHours = departure?.cutoffHours ?? null;
  let cutoffAt: Date | null = null;
  if (departure && cutoffHours !== null) {
    cutoffAt = new Date(departure.departureDate.getTime() - cutoffHours * HOUR_MS);
    if (p.now.getTime() > cutoffAt.getTime()) {
      reasons.push({ code: 'CUTOFF_PASSED', message: `Booking cut-off (${cutoffHours}h before departure) has passed` });
    }
  }
  return { reasons, cutoffAt, cutoffHours };
};

const pickPriceGroup = (groups: PriceGroupData[], pax: number): PriceGroupData | null =>
  groups
    .filter((g) => g.minPeople <= pax && pax <= g.maxPeople)
    // narrowest slab first (most specific), default flag breaks ties
    .sort((a, b) => a.maxPeople - a.minPeople - (b.maxPeople - b.minPeople) || Number(b.isDefault) - Number(a.isDefault))[0] ?? null;

const resolveBase = (i: RateInput): { unit: Dec; source: BaseRateSource } => {
  const group = pickPriceGroup(i.priceGroups, i.paxCount);
  if (group) {
    const offer = group.offerUnitPrice && group.offerUnitPrice.greaterThan(0) ? group.offerUnitPrice : null;
    return { unit: round2(offer ?? group.unitPrice), source: 'TIER_PRICE_GROUP' };
  }
  if (i.departure && i.departure.departureCost.greaterThan(0)) {
    return { unit: round2(i.departure.departureCost), source: 'DEPARTURE_DEFAULT' };
  }
  // package.discount is a flat per-person amount; applied only when configured.
  const discount = i.pkg.discount && i.pkg.discount.greaterThan(0) ? i.pkg.discount : ZERO;
  const unit = i.pkg.price.minus(discount);
  return { unit: round2(unit.isNegative() ? ZERO : unit), source: 'PACKAGE_DEFAULT' };
};

/**
 * Deterministic, side-effect-free rate resolution. Ineligible results still carry the computed prices.
 *
 * Price precedence (all NET, per person):
 *   1. AGENT_PRICE — the agency's own USD price, converted to its settlement currency at the live NRB rate
 *      (NPR / INR, whole rupees). No rate available → still priced in USD, but not bookable.
 *   2. PACKAGE_B2B_NET — the package's all-agents USD price; USD agencies only.
 * With neither, the package list price is shown for reference and the booking is blocked.
 */
export const resolveRate = (i: RateInput): RateResult => {
  const policy = evaluatePolicy({ departure: i.departure, travelDate: i.travelDate, paxCount: i.paxCount, now: i.now });
  const warnings: PolicyIssue[] = [];
  const reasons: PolicyIssue[] = [...policy.reasons];
  const base = resolveBase(i);
  const pax = new Dec(Math.max(1, i.paxCount));

  const priced = (r: Pick<RateResult, 'rateSource' | 'currency' | 'unitPrice' | 'agentUnitPriceUsd' | 'exchangeRate'>): RateResult => {
    const netPayable = round2(r.unitPrice.times(pax));
    return {
      ...r,
      eligible: reasons.length === 0,
      reasons,
      warnings,
      baseRateSource: base.source,
      paxCount: i.paxCount,
      grossAmount: netPayable,
      netPayable,
      cutoffAt: policy.cutoffAt,
      cutoffHours: policy.cutoffHours,
    };
  };

  const agentUsd = i.agentUnitPriceUsd && i.agentUnitPriceUsd.greaterThan(0) ? i.agentUnitPriceUsd : null;
  if (agentUsd) {
    const converted = convertUsd(agentUsd, i.settlementCurrency, i.fx);
    if (!converted) {
      reasons.push({ code: 'FX_UNAVAILABLE', message: `The USD to ${i.settlementCurrency} exchange rate is unavailable right now. Please try again shortly.` });
    }
    return priced({
      rateSource: 'AGENT_PRICE',
      currency: converted?.currency ?? BASE_CATALOG_CURRENCY,
      unitPrice: converted?.price ?? round2(agentUsd),
      agentUnitPriceUsd: round2(agentUsd),
      exchangeRate: converted?.rate ?? null,
    });
  }

  // Catalog (USD) pricing. For a non-USD agency these numbers are reference only: booking is blocked.
  const catalogUsable = i.settlementCurrency === BASE_CATALOG_CURRENCY;
  const packageNet = i.pkg.b2bNetPrice && i.pkg.b2bNetPrice.greaterThan(0) ? round2(i.pkg.b2bNetPrice) : null;

  if (!catalogUsable) {
    reasons.push({ code: 'NO_PRICE_IN_CURRENCY', message: 'No price is set for this package for your agency. Contact us to get one.' });
  } else if (!packageNet) {
    reasons.push({ code: 'NO_AGENT_PRICE', message: 'No agent price is set for this package. Contact us to get one.' });
    if (base.unit.isZero()) warnings.push({ code: 'ZERO_PRICE', message: 'Resolved list price is zero — check package pricing' });
  }

  return priced({
    rateSource: packageNet ? 'PACKAGE_B2B_NET' : base.source,
    currency: BASE_CATALOG_CURRENCY,
    unitPrice: packageNet ?? base.unit,
    agentUnitPriceUsd: null,
    exchangeRate: null,
  });
};
