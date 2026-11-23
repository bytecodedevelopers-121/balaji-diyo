import { Prisma, PrismaClient } from '@prisma/client';

const OPEN = ['PENDING_PAYMENT', 'CONFIRMED', 'AMENDMENT_REQUESTED'] as const;

export class B2BReportRepository {
  constructor(private prisma: PrismaClient) {}

  partnersByStatus() {
    return this.prisma.b2BPartner.groupBy({ by: ['status'], where: { deletedAt: null }, _count: { _all: true } });
  }

  bookingsByStatus(from: Date, to: Date) {
    return this.prisma.booking.groupBy({ by: ['b2bStatus'], where: { channel: 'B2B', createdAt: { gte: from, lte: to } }, _count: { _all: true }, _sum: { numberOfTraveller: true, netPayable: true } });
  }

  async collected(from: Date, to: Date) {
    const rows = await this.prisma.b2BBookingPayment.groupBy({ by: ['direction'], where: { createdAt: { gte: from, lte: to } }, _sum: { amount: true } });
    return { in: rows.find((r) => r.direction === 'IN')?._sum.amount ?? null, out: rows.find((r) => r.direction === 'OUT')?._sum.amount ?? null };
  }

  /** What agencies still owe on open bookings, and how much of it is late. */
  openReceivables(now: Date) {
    return this.prisma.booking.findMany({
      where: { channel: 'B2B', b2bStatus: { in: [...OPEN] }, paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] } },
      select: { b2bPartnerId: true, netPayable: true, amountPaid: true, balanceDueAt: true, advanceDueAt: true, b2bStatus: true, numberOfTraveller: true, b2bPartner: { select: { legalName: true, partnerCode: true } } },
    }).then((rows) => rows.map((r) => ({ ...r, late: !!r.balanceDueAt && r.balanceDueAt < now })));
  }

  pendingProofs() {
    return this.prisma.b2BPaymentProof.aggregate({ where: { status: 'PENDING' }, _count: { _all: true }, _sum: { amount: true } });
  }

  topPartners(from: Date, to: Date) {
    return this.prisma.booking.groupBy({
      by: ['b2bPartnerId'], where: { channel: 'B2B', b2bStatus: { in: ['CONFIRMED', 'COMPLETED', 'PENDING_PAYMENT', 'AMENDMENT_REQUESTED'] }, createdAt: { gte: from, lte: to } },
      _sum: { numberOfTraveller: true, netPayable: true, amountPaid: true }, _count: { _all: true }, orderBy: { _sum: { numberOfTraveller: 'desc' } }, take: 8,
    });
  }

  partnerNames(ids: string[]) {
    return this.prisma.b2BPartner.findMany({ where: { id: { in: ids } }, select: { id: true, legalName: true, partnerCode: true } });
  }

  upcomingDepartures(where: Prisma.DepartureWhereInput, take: number) {
    return this.prisma.departure.findMany({
      where, orderBy: { departureDate: 'asc' }, take,
      select: { id: true, departureDate: true, totalSeats: true, bookedSeats: true, heldSeats: true, package: { select: { id: true, title: true } } },
    });
  }

  /** B2B bookings on the given departures with the facts the readiness check needs. */
  bookingsForDepartures(departureIds: string[]) {
    return this.prisma.booking.findMany({
      where: { channel: 'B2B', departureId: { in: departureIds }, b2bStatus: { in: [...OPEN, 'COMPLETED'] } },
      select: {
        id: true, departureId: true, endDate: true, netPayable: true, amountPaid: true, package: { select: { title: true } },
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
        bookingNumber: true, b2bStatus: true, paymentStatus: true, createdAt: true, startDate: true, numberOfTraveller: true, netPayable: true, amountPaid: true, totalPrice: true, agentMarkup: true, commissionAmount: true,
        advanceRequired: true, advanceDueAt: true, balanceDueAt: true, fullName: true, package: { select: { title: true } }, b2bPartner: { select: { legalName: true, partnerCode: true } },
      },
    });
  }
}
