import { ensurePartnerRole } from '../b2b-common/b2b-permissions';
import { Prisma, PrismaClient, B2BPartnerStatus, B2BUserRole } from '@prisma/client';
import { buildAuditEntry } from '../b2b-common/b2b-audit';
import { kycDocumentSelect, partnerDetailInclude, teamUserSelect } from '../b2b-common/b2b-partner.mapper';

/** Money still tied to an agency's current currency, read with its row locked so no booking or payment can slip in. */
export interface CurrencyLocks { walletBalance: Prisma.Decimal; unpaidBookings: number; pendingProofs: number }

export interface DecisionPlan {
  expectedStatus: B2BPartnerStatus;
  data: Prisma.B2BPartnerUncheckedUpdateManyInput;
  audit: Prisma.ActivityLogUncheckedCreateInput[];
}

const listInclude = {
  kycDocuments: { select: { isVerified: true } },
  _count: { select: { users: true } },
} as const satisfies Prisma.B2BPartnerInclude;

export class B2BAdminRepository {
  constructor(private prisma: PrismaClient) {}

  // ── Partners ──────────────────────────────────────────────────────────────

  findUserByEmail(email: string) {
    return this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } });
  }

  findPartnerByTaxNumber(n: string, excludeId?: string) {
    return this.prisma.b2BPartner.findFirst({ where: { taxOrRegNumber: n, deletedAt: null, ...(excludeId ? { id: { not: excludeId } } : {}) }, select: { id: true } });
  }

  findOtherUserByEmail(email: string, excludeUserId: string) {
    return this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, id: { not: excludeUserId } }, select: { id: true } });
  }

  findPartnerUser(partnerId: string, userId: string) {
    return this.prisma.user.findFirst({ where: { id: userId, b2bPartnerId: partnerId, deletedAt: null }, select: { id: true, email: true, firstName: true, lastName: true } });
  }

  updatePartnerDetails(partnerId: string, data: Prisma.B2BPartnerUncheckedUpdateInput, audit: Prisma.ActivityLogUncheckedCreateInput) {
    return this.prisma.$transaction(async (tx) => {
      await tx.b2BPartner.update({ where: { id: partnerId }, data, select: { id: true } });
      await tx.activityLog.create({ data: audit });
    });
  }

  updatePartnerUser(userId: string, data: Prisma.UserUncheckedUpdateInput, audit: Prisma.ActivityLogUncheckedCreateInput) {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id: userId }, data, select: teamUserSelect });
      await tx.activityLog.create({ data: audit });
      return user;
    });
  }

  ensurePartnerRole(b2bRole: B2BUserRole = 'AGENCY_ADMIN') {
    return ensurePartnerRole(this.prisma, b2bRole);
  }

  /** Staff-created agency: already approved (ACTIVE) with its first admin user and a one-time password-setup link. */
  createActivePartner(input: {
    partnerId: string; partnerCode: string; roleId: string; adminId: string; passwordHash: string; tempPasswordExpiresAt: Date;
    partner: Prisma.B2BPartnerUncheckedCreateInput; contacts?: { name: string; designation: string; phone?: string; email?: string; isPrimary: boolean }[]; admin: { email: string; firstName: string; lastName: string };
  }) {
    return this.prisma.$transaction(async (tx) => {
      const partner = await tx.b2BPartner.create({ data: { ...input.partner, id: input.partnerId, partnerCode: input.partnerCode, status: 'ACTIVE', kycVerifiedAt: new Date() }, select: { id: true, partnerCode: true, legalName: true, status: true } });
      if (input.contacts?.length) await tx.b2BPartnerContact.createMany({ data: input.contacts.map((c) => ({ ...c, partnerId: partner.id })) });
      const user = await tx.user.create({
        data: { email: input.admin.email, password: input.passwordHash, firstName: input.admin.firstName, lastName: input.admin.lastName, roleId: input.roleId, isSuperAdmin: false, isActive: true, b2bPartnerId: partner.id, b2bRole: 'AGENCY_ADMIN', mustChangePassword: true, tempPasswordExpiresAt: input.tempPasswordExpiresAt },
        select: { id: true, email: true },
      });
      await tx.activityLog.create({
        data: buildAuditEntry({
          actorType: 'admin', actorId: input.adminId, action: 'partner.created_by_staff', title: 'Partner created by staff', category: 'b2b_partner', categoryId: partner.id,
          data: { partnerCode: partner.partnerCode, legalName: partner.legalName, adminEmail: user.email, temporaryPasswordExpiresAt: input.tempPasswordExpiresAt.toISOString() },
        }),
      });
      return { partner, user };
    });
  }

  async listPartners(where: Prisma.B2BPartnerWhereInput, skip: number, take: number) {
    const [items, total] = await Promise.all([
      this.prisma.b2BPartner.findMany({ where, include: listInclude, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.b2BPartner.count({ where }),
    ]);
    return { items, total };
  }

  findPartnerDetail(id: string) {
    return this.prisma.b2BPartner.findFirst({
      where: { id, deletedAt: null },
      include: {
        ...partnerDetailInclude,
        contacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
        users: { where: { deletedAt: null }, select: teamUserSelect, orderBy: { createdAt: 'asc' } },
      },
    });
  }

  /** Replaces the agency's contact list: rows with a known id are updated, new rows created, omitted rows deleted. */
  saveContacts(partnerId: string, rows: { id?: string; name: string; designation: string; phone: string | null; email: string | null; isPrimary: boolean }[], audit: Prisma.ActivityLogUncheckedCreateInput) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.b2BPartnerContact.findMany({ where: { partnerId }, select: { id: true } });
      const have = new Set(existing.map((e) => e.id));
      const keep = new Set(rows.filter((r) => r.id).map((r) => r.id as string));
      for (const id of keep) if (!have.has(id)) throw Object.assign(new Error('Unknown contact'), { unknownContact: true });
      await tx.b2BPartnerContact.deleteMany({ where: { partnerId, id: { notIn: [...keep] } } });
      for (const r of rows) {
        const { id, ...data } = r;
        if (id) await tx.b2BPartnerContact.update({ where: { id }, data });
        else await tx.b2BPartnerContact.create({ data: { ...data, partnerId } });
      }
      await tx.activityLog.create({ data: audit });
      return tx.b2BPartnerContact.findMany({ where: { partnerId }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] });
    });
  }

  findPartnerCore(id: string) {
    return this.prisma.b2BPartner.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, status: true, currency: true, walletBalance: true, kycVerifiedAt: true },
    });
  }

  countVerifiedDocuments(partnerId: string) {
    return this.prisma.b2BKycDocument.count({ where: { partnerId, isVerified: true } });
  }

  // ── KYC documents ─────────────────────────────────────────────────────────

  /** Scoped by both ids so a document can never be reviewed under the wrong partner. */
  findDocument(partnerId: string, docId: string) {
    return this.prisma.b2BKycDocument.findFirst({ where: { id: docId, partnerId, partner: { deletedAt: null } } });
  }

  reviewDocument(
    partnerId: string,
    docId: string,
    data: { isVerified: boolean; verifiedAt: Date | null; notes: string | null },
    audit: Prisma.ActivityLogUncheckedCreateInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const doc = await tx.b2BKycDocument.update({ where: { id: docId }, data, select: kycDocumentSelect });
      await tx.activityLog.create({ data: audit });
      return doc;
    });
  }

  addDocuments(
    partnerId: string,
    documents: { docType: string; fileUrl: string; fileName: string }[],
    audit: (created: { id: string; docType: string }[]) => Prisma.ActivityLogUncheckedCreateInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const created = await Promise.all(documents.map((d) => tx.b2BKycDocument.create({ data: { partnerId, ...d }, select: kycDocumentSelect })));
      await tx.activityLog.create({ data: audit(created) });
      return created;
    });
  }

  updateDocument(docId: string, data: Prisma.B2BKycDocumentUncheckedUpdateInput, audit: Prisma.ActivityLogUncheckedCreateInput) {
    return this.prisma.$transaction(async (tx) => {
      const doc = await tx.b2BKycDocument.update({ where: { id: docId }, data, select: kycDocumentSelect });
      await tx.activityLog.create({ data: audit });
      return doc;
    });
  }

  // ── Decisions ─────────────────────────────────────────────────────────────

  /**
   * Compare-and-set on status: the update only applies if the partner is still
   * in the status the service validated the transition against. Returns false
   * (nothing written, no audit rows) if an admin changed it concurrently. For a currency change,
   * `assertCurrencyFree` is called with the agency locked; throwing rolls everything back.
   */
  applyDecision(partnerId: string, plan: DecisionPlan, assertCurrencyFree: (locks: CurrencyLocks) => void): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      if (plan.data.currency) {
        await tx.$queryRaw`SELECT id FROM b2b_partners WHERE id = ${partnerId} FOR UPDATE`;
        const partner = await tx.b2BPartner.findUniqueOrThrow({ where: { id: partnerId }, select: { walletBalance: true } });
        const unpaidBookings = await tx.booking.count({
          where: { b2bPartnerId: partnerId, channel: 'B2B', b2bStatus: { not: 'CANCELLED' }, paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] } },
        });
        const pendingProofs = await tx.b2BPaymentProof.count({ where: { partnerId, status: 'PENDING' } });
        assertCurrencyFree({ walletBalance: partner.walletBalance, unpaidBookings, pendingProofs });
      }
      const { count } = await tx.b2BPartner.updateMany({
        where: { id: partnerId, status: plan.expectedStatus, deletedAt: null },
        data: plan.data,
      });
      if (count === 0) return false;
      if (plan.audit.length > 0) await tx.activityLog.createMany({ data: plan.audit });
      return true;
    });
  }
}
