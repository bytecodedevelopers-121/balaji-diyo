import { PrismaClient } from '@prisma/client';
import { partnerDetailInclude } from '../b2b-common/b2b-partner.mapper';

export class B2BOnboardingRepository {
  constructor(private prisma: PrismaClient) {}

  findPartnerDetail(partnerId: string) {
    return this.prisma.b2BPartner.findFirst({ where: { id: partnerId, deletedAt: null }, include: partnerDetailInclude });
  }

  findKycDocument(partnerId: string, docId: string) {
    return this.prisma.b2BKycDocument.findFirst({ where: { id: docId, partnerId, partner: { deletedAt: null } } });
  }
}
