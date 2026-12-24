import { Prisma, PrismaClient } from '@prisma/client';
import { DUE_STATUSES } from '../b2b-finance/b2b-finance.repository';

const OPEN = ['CONFIRMED', 'AMENDMENT_REQUESTED'] as const;

export class B2BReportRepository {
  constructor(private prisma: PrismaClient) {}

  partnersByStatus() {
    return this.prisma.b2BPartner.groupBy({ by: ['status'], where: { deletedAt: null }, _count: { _all: true } });
  }

  bookingsByStatus(from: Date, to: Date) {
    return this.prisma.booking.groupBy({ by: ['b2bStatus', 'currency'], where: { channel: 'B2B', createdAt: { gte: from, lte: to } }, _count: { _all: true }, _sum: { numberOfTraveller: true, netPayable: true } });
  }

  /** Payment rows by direction and currency (agencies settle in different currencies; never summed across them). */
  collected(from: Date, to: Date) {
    return this.prisma.b2BBookingPayment.groupBy({ by: ['direction', 'currency'], where: { createdAt: { gte: from, lte: to } }, _sum: { amount: true } });
  }

  /** What agencies still owe, on the same bookings every "amount due" counts (a trip can finish before it is paid for). */
  openReceivables() {
    return this.prisma.booking.findMany({
      where: { channel: 'B2B', b2bStatus: { in: [...DUE_STATUSES] }, paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] } },
      select: { b2bPartnerId: true, netPayable: true, amountPaid: true, currency: true, b2bStatus: true, numberOfTraveller: true, b2bPartner: { select: { legalName: true, partnerCode: true } } },
    });
  }

  pendingProofs() {
    return this.prisma.b2BPaymentProof.groupBy({ by: ['currency'], where: { status: 'PENDING' }, _count: { _all: true }, _sum: { amount: true } });
  }

  topPartners(from: Date, to: Date) {
    return this.prisma.booking.groupBy({
      by: ['b2bPartnerId'], where: { channel: 'B2B', b2bStatus: { in: ['CONFIRMED', 'COMPLETED', 'AMENDMENT_REQUESTED'] }, createdAt: { gte: from, lte: to } },
      _sum: { numberOfTraveller: true, netPayable: true, amountPaid: true }, _count: { _all: true }, orderBy: { _sum: { numberOfTraveller: 'desc' } }, take: 8,
    });
  }

  // ── one agency ──────────────────────────────────────────────────────────
  partnerProofsPending(partnerId: string) {
    return this.prisma.b2BPaymentProof.groupBy({ by: ['currency'], where: { partnerId, status: 'PENDING' }, _count: { _all: true }, _sum: { amount: true } });
  }

  async partnerBookingsToDecide(partnerId: string): Promise<{ approvals: number; amendments: number }> {
    const where = { b2bPartnerId: partnerId, channel: 'B2B' } as const;
    const [bookings, customs, amendments] = await Promise.all([
      this.prisma.booking.count({ where: { ...where, b2bStatus: 'PENDING_APPROVAL' } }),
      this.prisma.customBooking.count({ where: { ...where, b2bStatus: 'PENDING_APPROVAL' } }),
      this.prisma.booking.count({ where: { ...where, b2bStatus: 'AMENDMENT_REQUESTED' } }),
    ]);
    return { approvals: bookings + customs, amendments };
  }

  partnerNextBooking(partnerId: string, from: Date) {
    return this.prisma.booking.findFirst({
      where: { b2bPartnerId: partnerId, channel: 'B2B', b2bStatus: { in: [...OPEN] }, startDate: { gte: from } },
      orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, bookingNumber: true, startDate: true, numberOfTraveller: true, package: { select: { title: true } } },
    });
  }

  partnerNextCustomBooking(partnerId: string, from: Date) {
    return this.prisma.customBooking.findFirst({
      where: { b2bPartnerId: partnerId, channel: 'B2B', b2bStatus: { in: [...OPEN] }, startDate: { gte: from } },
      orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, startDate: true, numberOfTraveller: true, package: { select: { title: true } } },
    });
  }

  partnerNames(ids: string[]) {
    return this.prisma.b2BPartner.findMany({ where: { id: { in: ids } }, select: { id: true, legalName: true, partnerCode: true, currency: true } });
  }

  upcomingDepartures(where: Prisma.DepartureWhereInput, take: number) {
    return this.prisma.departure.findMany({
      where, orderBy: { departureDate: 'asc' }, take,
      select: { id: true, departureDate: true, totalSeats: true, bookedSeats: true, package: { select: { id: true, title: true } } },
    });
  }

  /** B2B bookings on the given departures with the facts the readiness check needs. */
  bookingsForDepartures(departureIds: string[]) {
    return this.prisma.booking.findMany({
      where: { channel: 'B2B', departureId: { in: departureIds }, b2bStatus: { in: [...OPEN, 'COMPLETED'] } },
      select: {
        id: true, departureId: true, endDate: true, netPayable: true, amountPaid: true, currency: true, package: { select: { title: true } },
        travellers: { select: { id: true, nationality: true, dateOfBirth: true, passportNo: true, passportExpiry: true, idType: true } },
      },
    });
  }

  documentTypesByTraveller(bookingIds: string[]) {
    return this.prisma.b2BTravellerDocument.findMany({ where: { bookingId: { in: bookingIds } }, select: { travellerId: true, docType: true } });
  }

  manifestRows(departureId: string) {
    return this.prisma.booking.findMany({
      where: { channel: 'B2B', departureId, b2bStatus: { in: [...OPEN, 'COMPLETED'] } },
      orderBy: { bookingNumber: 'asc' },
      select: {
        id: true, bookingNumber: true, b2bStatus: true, paymentStatus: true, endDate: true, startDate: true, package: { select: { title: true } }, b2bPartner: { select: { legalName: true, partnerCode: true } },
        travellers: { orderBy: [{ isLead: 'desc' }, { createdAt: 'asc' }], select: { id: true, fullName: true, gender: true, dateOfBirth: true, nationality: true, idType: true, passportNo: true, passportExpiry: true, mobileNumber: true, email: true, emergencyContact: true, dietary: true, isLead: true } },
      },
    });
  }

  findDeparture(id: string) {
    return this.prisma.departure.findUnique({ where: { id }, select: { id: true, departureDate: true, package: { select: { title: true } } } });
  }

  bookingsForExport(where: Prisma.BookingWhereInput, take: number) {
    return this.prisma.booking.findMany({
      where, orderBy: { createdAt: 'desc' }, take,
      select: {
        bookingNumber: true, b2bStatus: true, paymentStatus: true, createdAt: true, startDate: true, numberOfTraveller: true, netPayable: true, amountPaid: true, totalPrice: true, agentMarkup: true, commissionAmount: true, currency: true,
        fullName: true, package: { select: { title: true } }, b2bPartner: { select: { legalName: true, partnerCode: true } },
      },
    });
  }
}
