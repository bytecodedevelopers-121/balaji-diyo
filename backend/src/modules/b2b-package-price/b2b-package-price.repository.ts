import { Prisma, PrismaClient } from '@prisma/client';
import type { Dec as Decimal } from '../b2b-common/b2b-money';

export class B2BPackagePriceRepository {
  constructor(private prisma: PrismaClient) {}

  findPartner(id: string) {
    return this.prisma.b2BPartner.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
  }

  async countPackages(ids: string[]): Promise<number> {
    return this.prisma.package.count({ where: { id: { in: ids }, deletedAt: null } });
  }

  listForPartner(partnerId: string) {
    return this.prisma.b2BPartnerPackagePrice.findMany({
      where: { partnerId },
      select: { packageId: true, currency: true, price: true, updatedAt: true },
      orderBy: [{ packageId: 'asc' }, { currency: 'asc' }],
    });
  }

  /** Upserts/clears every row atomically; always scoped to the one partner. */
  save(partnerId: string, rows: { packageId: string; currency: 'NPR' | 'INR' | 'USD'; price: Decimal | null }[], audit: Prisma.ActivityLogUncheckedCreateInput) {
    return this.prisma.$transaction([
      ...rows.map((r) => {
        const where = { partnerId_packageId_currency: { partnerId, packageId: r.packageId, currency: r.currency } };
        return r.price === null
          ? this.prisma.b2BPartnerPackagePrice.deleteMany({ where: { partnerId, packageId: r.packageId, currency: r.currency } })
          : this.prisma.b2BPartnerPackagePrice.upsert({
              where,
              create: { partnerId, packageId: r.packageId, currency: r.currency, price: r.price },
              update: { price: r.price },
            });
      }),
      this.prisma.activityLog.create({ data: audit, select: { id: true } }),
    ]);
  }
}
