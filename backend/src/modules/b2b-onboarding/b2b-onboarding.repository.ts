import { Prisma, PrismaClient } from '@prisma/client';
import { kycDocumentSelect, partnerDetailInclude } from '../b2b-common/b2b-partner.mapper';

export class B2BOnboardingRepository {
  constructor(private prisma: PrismaClient) {}

  findPartnerDetail(partnerId: string) {
    return this.prisma.b2BPartner.findFirst({ where: { id: partnerId, deletedAt: null }, include: partnerDetailInclude });
  }

  /** Not yet looked at: a rejected document always carries a reviewer note. */
  countAwaitingReview(partnerId: string) {
    return this.prisma.b2BKycDocument.count({ where: { partnerId, isVerified: false, notes: null } });
  }

  addKycDocument(
    data: { partnerId: string; docType: string; fileUrl: string; fileName: string },
    audit: (doc: { id: string; docType: string }) => Prisma.ActivityLogUncheckedCreateInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const doc = await tx.b2BKycDocument.create({ data, select: kycDocumentSelect });
      await tx.activityLog.create({ data: audit(doc) });
      return doc;
    });
  }

  findKycDocument(partnerId: string, docId: string) {
    return this.prisma.b2BKycDocument.findFirst({ where: { id: docId, partnerId, partner: { deletedAt: null } } });
  }
}
