import { Prisma, PrismaClient } from '@prisma/client';

const partnerSelect = { select: { id: true, partnerCode: true, legalName: true, tradeName: true } } as const;
const bookingSelect = { select: { id: true, bookingNumber: true } } as const;

export class B2BPaymentProofRepository {
  constructor(private prisma: PrismaClient) {}

  create(data: Prisma.B2BPaymentProofUncheckedCreateInput) {
    return this.prisma.b2BPaymentProof.create({ data });
  }

  /** A live (non-rejected) proof already using this method + reference — same normalisation as the unique index. */
  async findLiveDuplicate(method: Prisma.B2BPaymentProofWhereInput['method'], referenceNo: string) {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM b2b_payment_proofs
      WHERE method = ${method as string}::"B2BPaymentMethod" AND lower(btrim("referenceNo")) = lower(btrim(${referenceNo})) AND status <> 'REJECTED'
      LIMIT 1`;
    return rows[0] ?? null;
  }

  /** The booking a receipt wants to pay, with what is still owed (null if it is not this agency's). */
  findBookingForProof(partnerId: string, bookingId: string, owner?: string) {
    return this.prisma.booking.findFirst({
      where: { id: bookingId, channel: 'B2B', b2bPartnerId: partnerId, ...(owner ? { b2bCreatedById: owner } : {}) },
      select: { id: true, bookingNumber: true, b2bStatus: true, netPayable: true, amountPaid: true, currency: true },
    });
  }

  /** Receipts already submitted against this booking and still waiting for finance — they reserve part of what is due. */
  async sumPendingForBooking(bookingId: string): Promise<string> {
    const r = await this.prisma.b2BPaymentProof.aggregate({ where: { bookingId, status: 'PENDING' }, _sum: { amount: true } });
    return (r._sum.amount ?? 0).toString();
  }

  countPending(partnerId: string) {
    return this.prisma.b2BPaymentProof.count({ where: { partnerId, status: 'PENDING' } });
  }

  async list(where: Prisma.B2BPaymentProofWhereInput, skip: number, take: number) {
    const [items, total] = await Promise.all([
      this.prisma.b2BPaymentProof.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take, include: { partner: partnerSelect, booking: bookingSelect } }),
      this.prisma.b2BPaymentProof.count({ where }),
    ]);
    return { items, total };
  }

  findById(id: string) {
    return this.prisma.b2BPaymentProof.findUnique({ where: { id }, include: { partner: partnerSelect, booking: bookingSelect } });
  }

  async findSubmitterEmail(userId: string): Promise<string | null> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    return u?.email ?? null;
  }
}
