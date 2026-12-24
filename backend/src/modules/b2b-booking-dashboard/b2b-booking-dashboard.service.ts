import { B2BBookingDashboardRepository, type DashboardWhere } from './b2b-booking-dashboard.repository';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { ApiError } from '../../common/exceptions/api-error';
import type { DashboardAgenciesQueryDtoType, DashboardBookingsQueryDtoType, DashboardFilterDtoType } from './b2b-booking-dashboard.dto';

const day = (s: string, end = false) => new Date(`${s}T${end ? '23:59:59.999' : '00:00:00.000'}Z`);
const todayUtc = () => new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);

/** Shared filter. Cancelled bookings are never shown; without an explicit range only upcoming travel is included. */
const bookingWhere = (f: DashboardFilterDtoType): DashboardWhere => {
  const from = f.from ? day(f.from) : f.includePast ? undefined : todayUtc();
  const to = f.to ? day(f.to, true) : undefined;
  return {
    channel: 'B2B',
    b2bPartnerId: f.partnerId ?? { not: null },
    b2bStatus: f.status ?? { not: 'CANCELLED' },
    ...(from || to ? { startDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
    ...(f.packageId ? { packageId: f.packageId } : {}),
    ...(f.destinationId ? { package: { destinationId: f.destinationId } } : {}),
    ...(f.q ? { b2bPartner: { OR: [{ legalName: { contains: f.q, mode: 'insensitive' as const } }, { tradeName: { contains: f.q, mode: 'insensitive' as const } }, { partnerCode: { contains: f.q, mode: 'insensitive' as const } }] } } : {}),
  };
};

export class B2BBookingDashboardService {
  constructor(private repository: B2BBookingDashboardRepository) {}

  /** Agencies that have matching bookings, nearest travel date first. */
  async agencies(dto: DashboardAgenciesQueryDtoType) {
    const where = bookingWhere(dto);
    const [a, b] = await Promise.all([
      this.repository.groupBookings(where),
      this.repository.groupCustomBookings(where),
    ]);
    const merged = new Map<string, { nextTravelDate: Date; bookingCount: number; travellerCount: number }>();
    for (const r of [...a, ...b]) {
      if (!r.b2bPartnerId || !r._min.startDate) continue;
      const cur = merged.get(r.b2bPartnerId);
      const date = r._min.startDate;
      merged.set(r.b2bPartnerId, {
        nextTravelDate: cur && cur.nextTravelDate < date ? cur.nextTravelDate : date,
        bookingCount: (cur?.bookingCount ?? 0) + r._count._all,
        travellerCount: (cur?.travellerCount ?? 0) + (r._sum.numberOfTraveller ?? 0),
      });
    }
    const partners = await this.repository.findPartners([...merged.keys()]);
    const rows = partners
      .map((p) => ({ ...p, ...(merged.get(p.id) as NonNullable<ReturnType<typeof merged.get>>) }))
      .sort((x, y) => x.nextTravelDate.getTime() - y.nextTravelDate.getTime() || x.legalName.localeCompare(y.legalName));

    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    return PaginationDto.create({ items: rows.slice(pagination.skip, pagination.skip + pagination.take), page: pagination.page, perPage: pagination.perPage, total: rows.length });
  }

  /** One agency's bookings (departure + custom), soonest travel first, with the lead client for a quick read. */
  async agencyBookings(partnerId: string, dto: DashboardBookingsQueryDtoType) {
    const partner = await this.repository.findPartner(partnerId);
    if (!partner) throw new ApiError(404, 'Agency not found');
    const where = bookingWhere({ ...dto, partnerId });
    const [bookings, customs] = await Promise.all([
      this.repository.findBookings(where),
      this.repository.findCustomBookings(where),
    ]);
    const rows = [
      ...bookings.map((b) => ({ kind: 'BOOKING' as const, id: b.id, reference: `BA-${b.bookingNumber}`, startDate: b.startDate, endDate: b.endDate, pax: b.numberOfTraveller, status: b.b2bStatus, paymentStatus: b.paymentStatus, netPayable: b.netPayable, currency: b.currency ?? partner.currency, package: b.package, leadClient: b.travellers[0]?.fullName ?? null })),
      ...customs.map((c) => ({ kind: 'CUSTOM' as const, id: c.id, reference: `CUSTOM-${c.id.slice(-6).toUpperCase()}`, startDate: c.startDate, endDate: c.endDate, pax: c.numberOfTraveller, status: c.b2bStatus, paymentStatus: null, netPayable: c.netPayable, currency: partner.currency, package: c.package, leadClient: c.travellers[0]?.fullName ?? null })),
    ].sort((x, y) => x.startDate.getTime() - y.startDate.getTime());
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    return { partner, ...PaginationDto.create({ items: rows.slice(pagination.skip, pagination.skip + pagination.take), page: pagination.page, perPage: pagination.perPage, total: rows.length }) };
  }

  /** Destinations that at least one active package belongs to, for the filter dropdown. */
  async destinations() {
    return this.repository.findDestinations();
  }
}
