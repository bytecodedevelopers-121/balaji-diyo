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
      select: { packageId: true, priceUsd: true, updatedAt: true },
      orderBy: { packageId: 'asc' },
    });
  }

  findPackage(id: string) {
    return this.prisma.package.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
  }

  countPartners(ids: string[]): Promise<number> {
    return this.prisma.b2BPartner.count({ where: { id: { in: ids }, deletedAt: null } });
  }

  listForPackage(packageId: string) {
    return this.prisma.b2BPartnerPackagePrice.findMany({
      where: { packageId, partner: { deletedAt: null } },
      select: { partnerId: true, priceUsd: true, updatedAt: true, partner: { select: { partnerCode: true, legalName: true, currency: true } } },
      orderBy: { partner: { legalName: 'asc' } },
    });
  }

  /** Upserts/clears every row atomically; always scoped to the one package. */
  saveForPackage(packageId: string, rows: { partnerId: string; priceUsd: Decimal | null }[], audit: Prisma.ActivityLogUncheckedCreateInput) {
    return this.prisma.$transaction([
      ...rows.map((r) =>
        r.priceUsd === null
          ? this.prisma.b2BPartnerPackagePrice.deleteMany({ where: { partnerId: r.partnerId, packageId } })
          : this.prisma.b2BPartnerPackagePrice.upsert({
              where: { partnerId_packageId: { partnerId: r.partnerId, packageId } },
              create: { partnerId: r.partnerId, packageId, priceUsd: r.priceUsd },
              update: { priceUsd: r.priceUsd },
            }),
      ),
      this.prisma.activityLog.create({ data: audit, select: { id: true } }),
    ]);
  }

  /** Upserts/clears every row atomically; always scoped to the one partner. */
  save(partnerId: string, rows: { packageId: string; priceUsd: Decimal | null }[], audit: Prisma.ActivityLogUncheckedCreateInput) {
    return this.prisma.$transaction([
      ...rows.map((r) =>
        r.priceUsd === null
          ? this.prisma.b2BPartnerPackagePrice.deleteMany({ where: { partnerId, packageId: r.packageId } })
          : this.prisma.b2BPartnerPackagePrice.upsert({
              where: { partnerId_packageId: { partnerId, packageId: r.packageId } },
              create: { partnerId, packageId: r.packageId, priceUsd: r.priceUsd },
              update: { priceUsd: r.priceUsd },
            }),
      ),
      this.prisma.activityLog.create({ data: audit, select: { id: true } }),
    ]);
  }
}
