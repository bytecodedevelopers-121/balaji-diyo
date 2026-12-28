import { Prisma, PrismaClient } from '@prisma/client';
import { dueBookingsWhere } from '../b2b-finance/b2b-finance.repository';

export class B2BSettlementRepository {
  constructor(private prisma: PrismaClient) {}

  groupBookings(partnerId: string, from: Date, to: Date) {
    return this.prisma.booking.groupBy({
      by: ['b2bStatus'],
      where: { b2bPartnerId: partnerId, channel: 'B2B', createdAt: { gte: from, lte: to } },
      _count: { _all: true },
      _sum: { netPayable: true },
    });
  }

  /** Verified payments received in the period, per agency and currency. */
  groupPayments(partnerIds: string[], from: Date, to: Date) {
    return this.prisma.b2BBookingPayment.groupBy({
      by: ['partnerId', 'currency'],
      where: { partnerId: { in: partnerIds }, createdAt: { gte: from, lte: to } },
      _count: { _all: true },
      _sum: { amount: true },
    });
  }

  /** Unpaid bookings per agency and currency (see splitDues). */
  groupDues(partnerIds: string[]) {
    return this.prisma.booking.groupBy({
      by: ['b2bPartnerId', 'currency'],
      where: dueBookingsWhere({ in: partnerIds }),
      _sum: { netPayable: true, amountPaid: true },
      _count: { _all: true },
    });
  }

  paymentRows(partnerId: string, from: Date, to: Date, limit: number) {
    return this.prisma.b2BBookingPayment.findMany({
      where: { partnerId, createdAt: { gte: from, lte: to } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
      select: { createdAt: true, receiptNo: true, amount: true, currency: true, note: true, booking: { select: { bookingNumber: true } } },
    });
  }

  async listPartners(skip: number, take: number) {
    const where: Prisma.B2BPartnerWhereInput = { deletedAt: null };
    const [partners, total] = await Promise.all([
      this.prisma.b2BPartner.findMany({ where, orderBy: { legalName: 'asc' }, skip, take, select: { id: true, partnerCode: true, legalName: true, status: true, currency: true } }),
      this.prisma.b2BPartner.count({ where }),
    ]);
    return { partners, total };
  }
}
