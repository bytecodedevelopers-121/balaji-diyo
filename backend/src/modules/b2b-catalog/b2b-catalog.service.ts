import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { B2BCatalogRepository } from './b2b-catalog.repository';
import { B2BPricingRepository } from '../b2b-pricing/b2b-pricing.repository';
import { computeAvailability } from '../b2b-inventory/availability';
import { isDepartureBookable, resolveRate } from '../b2b-pricing/pricing.engine';
import type { DepartureData, PackageData, PriceGroupData, RateResult } from '../b2b-pricing/pricing.types';
import type { Dec } from '../b2b-common/b2b-money';
import { fxView, priceInAllCurrencies } from '../b2b-common/b2b-fx';
import { tryGetUsdRates, type UsdRates } from '../../lib/exchange-rate';
import type { AllotmentSeats, DepartureSeats } from '../b2b-inventory/availability';
import type { ListCatalogQueryDtoType } from './dto';

interface DepartureRow extends DepartureSeats {
  id: string;
  departureCost: Dec;
  departureStatus: string;
  cutoffHours: number;
  allotments: AllotmentSeats[];
}

const toDepartureData = (d: DepartureRow): DepartureData => ({
  departureDate: d.departureDate, departureCost: d.departureCost, cutoffHours: d.cutoffHours, departureStatus: d.departureStatus,
});

type AgencyPrice = { settlementCurrency: string; agentUnitPriceUsd: Dec | null; fx: UsdRates | null };

/** The agency's own USD price for a package; resolveRate converts it to the settlement currency. */
const agencyPrice = (usd: Dec | null, settlementCurrency: string, fx: UsdRates | null): AgencyPrice => ({
  settlementCurrency,
  agentUnitPriceUsd: usd,
  fx,
});

/** The agency's USD price with its NPR / INR equivalents, for display (empty when it has no own price). */
const agentPriceList = (usd: Dec | null, fx: UsdRates | null) => (usd ? priceInAllCurrencies(usd, fx).map(({ currency, price }) => ({ currency, price })) : []);

/** Compact rate for catalog display, per person (party of 1). */
const rateSummary = (r: RateResult) => ({
  rateSource: r.rateSource, currency: r.currency, paxCount: r.paxCount, unitPrice: r.unitPrice,
  agentUnitPriceUsd: r.agentUnitPriceUsd, exchangeRate: r.exchangeRate,
  netPayable: r.netPayable, grossAmount: r.grossAmount,
  eligible: r.eligible, reasons: r.reasons,
});

export class B2BCatalogService {
  constructor(
    private repository: B2BCatalogRepository,
    private pricing: B2BPricingRepository,
  ) {}

  /** Returns the agency's settlement currency: catalog rates are resolved in it. */
  private async assertActivePartner(partnerId: string): Promise<{ currency: string }> {
    const partner = await this.pricing.findPartner(partnerId);
    if (!partner) throw new ApiError(404, 'Partner not found');
    if (partner.status !== 'ACTIVE') throw new ApiError(403, 'Partner account is not active');
    return { currency: partner.currency };
  }

  private departureView(
    d: DepartureRow, partnerId: string, pkg: PackageData, groups: PriceGroupData[], now: Date, price: AgencyPrice,
  ) {
    const rate = resolveRate({
      pkg, priceGroups: groups, departure: toDepartureData(d), travelDate: d.departureDate, paxCount: 1, now, ...price,
    });
    const availability = computeAvailability(d, d.allotments, partnerId, now);
    return {
      id: d.id,
      departureDate: d.departureDate,
      departureStatus: d.departureStatus,
      bookable: isDepartureBookable(toDepartureData(d), now) && rate.eligible && (availability.available === null || availability.available > 0),
      cutoffAt: rate.cutoffAt,
      // Computed numbers only — other partners' allotments are never exposed.
      availability: { capacityTracked: availability.available !== null, available: availability.available, source: availability.source, allotmentReleaseAt: availability.allotmentReleaseAt },
      rate: rateSummary(rate),
    };
  }

  async list(partnerId: string, dto: ListCatalogQueryDtoType) {
    const { currency } = await this.assertActivePartner(partnerId);
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    const { rows, total, fx } = await this.catalogRows(partnerId, currency, dto.q, pagination.skip, pagination.take);
    return { ...PaginationDto.create({ items: rows, page: pagination.page, perPage: pagination.perPage, total }), fx: fxView(fx) };
  }

  /**
   * Staff view of what an agency pays for each active package: the same rate the partner portal shows
   * (own price, else the all-agents price, per resolveRate). Unlike the portal it works for
   * a suspended agency too, so staff can check its prices before reactivating it.
   */
  async effectivePricesForStaff(partnerId: string) {
    const partner = await this.pricing.findPartner(partnerId);
    if (!partner) throw new ApiError(404, 'Partner not found');
    const { rows } = await this.catalogRows(partnerId, partner.currency, undefined, 0, 500);
    return rows.map((r) => ({ packageId: r.id, title: r.title, settlementCurrency: r.settlementCurrency, rate: r.rate }));
  }

  private async catalogRows(partnerId: string, currency: string, q: string | undefined, skip: number, take: number) {
    const now = new Date();
    const { items, total } = await this.repository.findPackagesPage(q, skip, take, now);
    const ids = items.map((p) => p.id);
    const [agentPrices, fx] = await Promise.all([
      this.repository.findAgentPrices(partnerId, ids),
      tryGetUsdRates(),
    ]);
    const usdById = new Map(agentPrices.map((a) => [a.packageId, a.priceUsd]));

    const rows = items.map((p) => {
      const next = p.departures[0] ?? null;
      const travelDate = next?.departureDate ?? now;
      const usd = usdById.get(p.id) ?? null;
      const price = agencyPrice(usd, currency, fx);
      const rate = resolveRate({
        pkg: p, priceGroups: p.priceGroups, departure: next ? toDepartureData(next) : null, travelDate, paxCount: 1, now, ...price,
      });
      const { priceGroups: _pg, departures: _d, _count, discount: _disc, b2bNetPrice: _net, ...summary } = p;
      return {
        ...summary,
        agentPrices: agentPriceList(usd, fx),
        settlementCurrency: currency,
        upcomingDepartures: _count.departures,
        nextDeparture: next ? this.departureView(next, partnerId, p, p.priceGroups, now, price) : null,
        rate: rateSummary(rate),
      };
    });
    return { rows, total, fx };
  }

  async detail(partnerId: string, packageId: string) {
    const { currency } = await this.assertActivePartner(partnerId);
    const pkg = await this.repository.findPackageDetail(packageId);
    if (!pkg) throw new ApiError(404, 'Package not found');
    const now = new Date();
    const [departures, agentPrices, fx] = await Promise.all([
      this.repository.findUpcomingDepartures(pkg.id, now),
      this.repository.findAgentPrices(partnerId, [pkg.id]),
      tryGetUsdRates(),
    ]);
    const usd = agentPrices[0]?.priceUsd ?? null;
    const price = agencyPrice(usd, currency, fx);
    // The price that applies right now (next departure, or today), so the portal can show it with its source.
    const next = departures[0] ?? null;
    const travelDate = next?.departureDate ?? now;
    const rate = resolveRate({
      pkg, priceGroups: pkg.priceGroups, departure: next ? toDepartureData(next) : null, travelDate, paxCount: 1, now, ...price,
    });
    const { discount: _disc, b2bNetPrice: _net, destination, grade, style, meals, accommodation, transportation, itinerary, ...publicFields } = pkg;
    return {
      ...publicFields,
      // Trip facts as plain labels (null when the package doesn't set one).
      facts: {
        destination: destination?.title ?? null,
        grade: grade?.title ?? null,
        style: style?.title ?? null,
        meals: meals?.title ?? null,
        accommodation: accommodation?.title ?? null,
        transportation: transportation?.title ?? null,
      },
      itinerary: itinerary && !itinerary.deletedAt
        ? itinerary.details.map((d) => ({
          id: d.id, day: d.itineraryDay, title: d.itineraryTitle, summary: d.itineraryShortDescription,
          accommodation: d.accommodation, meals: d.meals, elevation: d.destinationElevation,
        }))
        : [],
      agentPrices: agentPriceList(usd, fx),
      settlementCurrency: currency,
      fx: fxView(fx),
      rate: rateSummary(rate),
      departures: departures.map((d) => this.departureView(d, partnerId, pkg, pkg.priceGroups, now, price)),
    };
  }
}
