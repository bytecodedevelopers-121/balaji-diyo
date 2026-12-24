import { Prisma, PrismaClient } from '@prisma/client';
import { dueBookingsWhere } from '../b2b-finance/b2b-finance.repository';

const walletRowSelect = {
  id: true,
  partnerCode: true,
  legalName: true,
  tradeName: true,
  country: true,
  status: true,
  currency: true,
  walletBalance: true,
  updatedAt: true,
} as const satisfies Prisma.B2BPartnerSelect;

const ledgerPartnerSelect = { id: true, partnerCode: true, legalName: true } as const satisfies Prisma.B2BPartnerSelect;

/** Cross-agency reads for the internal wallet console. Read-only: every balance change goes through B2BLedgerService. */
export class B2BWalletAdminRepository {
  constructor(private prisma: PrismaClient) {}

  async listWallets(where: Prisma.B2BPartnerWhereInput, orderBy: Prisma.B2BPartnerOrderByWithRelationInput[], skip: number, take: number) {
    const [items, total] = await Promise.all([
      this.prisma.b2BPartner.findMany({ where, select: walletRowSelect, orderBy, skip, take }),
      this.prisma.b2BPartner.count({ where }),
    ]);
    return { items, total };
  }

  /** Latest ledger entry per agency (one indexed lookup each; pages are at most 100 rows). */
  async lastEntries(partnerIds: string[]) {
    const rows = await Promise.all(
      partnerIds.map((partnerId) =>
        this.prisma.b2BLedgerEntry.findFirst({
          where: { partnerId },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { partnerId: true, createdAt: true, entryType: true, direction: true, amount: true, currency: true },
        }),
      ),
    );
    return new Map(rows.filter((r): r is NonNullable<typeof r> => !!r).map((r) => [r.partnerId, r]));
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

  /** Balance totals per settlement currency over live agencies. */
  balancesByCurrency() {
    return this.prisma.b2BPartner.groupBy({
      by: ['currency'],
      where: { deletedAt: null },
      _sum: { walletBalance: true },
      _count: { _all: true },
      orderBy: { currency: 'asc' },
    });
  }

  /** Live agencies matching `where`, counted per settlement currency. */
  countByCurrency(where: Prisma.B2BPartnerWhereInput) {
    return this.prisma.b2BPartner.groupBy({ by: ['currency'], where: { deletedAt: null, ...where }, _count: { _all: true }, orderBy: { currency: 'asc' } });
  }

  /** Credits and debits per currency since `since`. */
  flowsSince(since: Date) {
    return this.prisma.b2BLedgerEntry.groupBy({
      by: ['currency', 'direction'],
      where: { createdAt: { gte: since } },
      _sum: { amount: true },
      _count: { _all: true },
    });
  }

  async listLedger(where: Prisma.B2BLedgerEntryWhereInput, skip: number, take: number) {
    const [items, total] = await Promise.all([
      this.prisma.b2BLedgerEntry.findMany({ where, include: { partner: { select: ledgerPartnerSelect } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take }),
      this.prisma.b2BLedgerEntry.count({ where }),
    ]);
    return { items, total };
  }
}
