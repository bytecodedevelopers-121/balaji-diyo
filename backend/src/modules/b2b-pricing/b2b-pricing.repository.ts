import { PrismaClient } from '@prisma/client';

export class B2BPricingRepository {
  constructor(private prisma: PrismaClient) {}

  findPartner(partnerId: string) {
    return this.prisma.b2BPartner.findFirst({
      where: { id: partnerId, deletedAt: null },
      select: { id: true, status: true, currency: true },
    });
  }

  findPackage(id: string) {
    return this.prisma.package.findFirst({
      where: { id, isActive: true, deletedAt: null },
      select: { id: true, title: true, price: true, discount: true, b2bNetPrice: true },
    });
  }

  findDeparture(id: string) {
    return this.prisma.departure.findUnique({
      where: { id },
      select: { id: true, packageId: true, departureDate: true, departureCost: true, departureStatus: true, cutoffHours: true, totalSeats: true, bookedSeats: true },
    });
  }

  findPriceGroups(packageId: string) {
    return this.prisma.priceGroup.findMany({
      where: { packageId },
      select: { minPeople: true, maxPeople: true, unitPrice: true, offerUnitPrice: true, isDefault: true },
    });
  }

  /** This agency's own per-person USD price for the package (null when none is set). */
  async findAgentUnitPriceUsd(partnerId: string, packageId: string) {
    const row = await this.prisma.b2BPartnerPackagePrice.findUnique({
      where: { partnerId_packageId: { partnerId, packageId } },
      select: { priceUsd: true },
    });
    return row?.priceUsd ?? null;
  }
}
