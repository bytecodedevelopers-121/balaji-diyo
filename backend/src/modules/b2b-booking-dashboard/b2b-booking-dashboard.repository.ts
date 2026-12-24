import { Prisma, PrismaClient } from '@prisma/client';

const pkgSelect = { select: { id: true, title: true, destination: { select: { id: true, title: true } } } } as const;
const partnerSelect = { id: true, partnerCode: true, legalName: true, tradeName: true, country: true, city: true, currency: true } as const;
const FETCH_CAP = 1000;

export type DashboardWhere = Prisma.BookingWhereInput & Prisma.CustomBookingWhereInput;

export class B2BBookingDashboardRepository {
  constructor(private prisma: PrismaClient) {}

  groupBookings(where: DashboardWhere) {
    return this.prisma.booking.groupBy({ by: ['b2bPartnerId'], where, _min: { startDate: true }, _count: { _all: true }, _sum: { numberOfTraveller: true } });
  }

  groupCustomBookings(where: DashboardWhere) {
    return this.prisma.customBooking.groupBy({ by: ['b2bPartnerId'], where, _min: { startDate: true }, _count: { _all: true }, _sum: { numberOfTraveller: true } });
  }

  findPartners(ids: string[]) {
    return this.prisma.b2BPartner.findMany({ where: { id: { in: ids } }, select: partnerSelect });
  }

  findPartner(id: string) {
    return this.prisma.b2BPartner.findFirst({ where: { id, deletedAt: null }, select: partnerSelect });
  }

  findBookings(where: DashboardWhere) {
    return this.prisma.booking.findMany({
      where, orderBy: { startDate: 'asc' }, take: FETCH_CAP,
      select: { id: true, bookingNumber: true, startDate: true, endDate: true, numberOfTraveller: true, b2bStatus: true, paymentStatus: true, netPayable: true, currency: true, package: pkgSelect, travellers: { where: { isLead: true }, take: 1, select: { fullName: true } } },
    });
  }

  findCustomBookings(where: DashboardWhere) {
    return this.prisma.customBooking.findMany({
      where, orderBy: { startDate: 'asc' }, take: FETCH_CAP,
      select: { id: true, startDate: true, endDate: true, numberOfTraveller: true, b2bStatus: true, netPayable: true, package: pkgSelect, travellers: { where: { isLead: true }, take: 1, select: { fullName: true } } },
    });
  }

  /** Destinations that at least one active package belongs to. */
  findDestinations() {
    return this.prisma.category.findMany({
      where: { destinationPackages: { some: { isActive: true, deletedAt: null } } },
      select: { id: true, title: true }, orderBy: { title: 'asc' },
    });
  }
}
