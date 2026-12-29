import { Prisma, PrismaClient } from '@prisma/client';
import { DUE_STATUSES, dueBookingsWhere } from '../b2b-finance/b2b-finance.repository';

export class B2BSettlementRepository {
  constructor(private prisma: PrismaClient) {}

  findPartner(id: string) {
    return this.prisma.b2BPartner.findFirst({ where: { id, deletedAt: null }, select: { id: true, partnerCode: true, legalName: true, currency: true } });
  }

  /** Every booking that may have been due by `to`, with what changed its balance. */
  statementBookings(partnerId: string, to: Date) {
    return this.prisma.booking.findMany({
      where: {
        b2bPartnerId: partnerId, channel: 'B2B', createdAt: { lte: to },
        OR: [{ b2bStatus: { in: [...DUE_STATUSES] } }, { b2bStatus: 'CANCELLED', OR: [{ confirmedAt: { not: null } }, { b2bPayments: { some: {} } }] }],
      },
      orderBy: { bookingNumber: 'asc' },
      select: {
        id: true, bookingNumber: true, currency: true, netPayable: true, amountPaid: true, b2bStatus: true, createdAt: true, updatedAt: true, confirmedAt: true, cancelledAt: true,
        package: { select: { title: true } },
        amendments: { where: { status: 'APPROVED' }, select: { priceDelta: true, resolvedAt: true } },
        b2bPayments: { select: { receiptNo: true, proofId: true, amount: true, createdAt: true } },
      },
    });
  }

  /** Transfer receipts submitted or decided in the period, newest first (without the storage key). */
  statementReceipts(partnerId: string, from: Date, to: Date) {
    const period = { gte: from, lte: to };
    return this.prisma.b2BPaymentProof.findMany({
      where: { partnerId, OR: [{ createdAt: period }, { reviewedAt: period }] },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true, bookingId: true, method: true, referenceNo: true, amount: true, currency: true, transferredAt: true, createdAt: true,
        status: true, receivedAmount: true, reviewedById: true, reviewedAt: true, reviewNote: true, booking: { select: { bookingNumber: true } },
      },
    });
  }

  findUserNames(ids: string[]) {
    return this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true, email: true } });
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

  async listPartners(skip: number, take: number) {
    const where: Prisma.B2BPartnerWhereInput = { deletedAt: null };
    const [partners, total] = await Promise.all([
      this.prisma.b2BPartner.findMany({ where, orderBy: { legalName: 'asc' }, skip, take, select: { id: true, partnerCode: true, legalName: true, status: true, currency: true } }),
      this.prisma.b2BPartner.count({ where }),
    ]);
    return { partners, total };
  }
}
