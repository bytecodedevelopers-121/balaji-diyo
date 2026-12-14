import { Prisma, B2BPartnerStatus } from '@prisma/client';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { B2BAdminRepository, DecisionPlan } from './b2b-admin.repository';
import { KycStorage } from '../b2b-common/b2b-kyc-storage';
import { buildAuditEntry } from '../b2b-common/b2b-audit';
import { toPartnerView } from '../b2b-common/b2b-partner.mapper';
import bcrypt from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { sendMail } from '../../lib/mail';
import type { UploadKycDocumentDtoType } from '../b2b-onboarding/dto';
import type { ContactPersonDtoType, SaveContactsDtoType, CreatePartnerDtoType, ListPartnersQueryDtoType, ReviewKycDtoType, UpdateKycDocumentDtoType, PartnerDecisionDtoType } from './dto';

/** Exactly one primary contact (the first, if none is marked); empty strings become null. */
const normalizeContacts = (list: ContactPersonDtoType[]) => {
  const primaries = list.filter((c) => c.isPrimary);
  if (primaries.length > 1) throw new ApiError(400, 'Only one contact can be primary');
  const idx = primaries[0] ? list.indexOf(primaries[0]) : 0;
  return list.map((c, i) => ({ id: c.id, name: c.name, designation: c.designation, phone: c.phone || null, email: c.email || null, isPrimary: i === idx }));
};

// from → allowed targets. Re-activating a SUSPENDED partner skips the KYC-document gate (already approved once).
const TRANSITIONS: Record<B2BPartnerStatus, B2BPartnerStatus[]> = {
  PENDING_KYC: ['ACTIVE', 'REJECTED'],
  REJECTED: ['ACTIVE'], // back to PENDING_KYC happens only through the partner's own resubmission
  ACTIVE: ['SUSPENDED'],
  SUSPENDED: ['ACTIVE'],
};

export class B2BAdminService {
  constructor(
    private repository: B2BAdminRepository,
    private storage: KycStorage,
  ) {}

  // ── Partners ──────────────────────────────────────────────────────────────

  /**
   * Staff create an agency directly (existing partners, offline onboarding): it starts ACTIVE, and its first admin sets
   * their own password through a one-time link (valid 3 days). The link is returned once so staff can pass it on when
   * email isn't configured; the password itself is never known to anyone.
   */
  async createPartner(adminId: string, dto: CreatePartnerDtoType) {
    if (await this.repository.findUserByEmail(dto.adminEmail)) throw new ApiError(409, 'An account with this email already exists');
    if (dto.taxOrRegNumber && (await this.repository.findPartnerByTaxNumber(dto.taxOrRegNumber))) throw new ApiError(409, 'A partner with this tax / registration number already exists');
    const role = await this.repository.ensurePartnerRole();

    const token = randomBytes(32).toString('base64url');
    const { adminFirstName, adminLastName, adminEmail, creditLimit, contacts, ...rest } = dto;
    const code = `JT-${Array.from(randomBytes(8), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')}`;
    const result = await this.repository.createActivePartner({
      partnerId: randomUUID(), partnerCode: code, roleId: role.id, adminId,
      passwordHash: await bcrypt.hash(randomBytes(24).toString('base64url'), 12), // unusable until the admin sets their own
      tokenHash: createHash('sha256').update(token).digest('hex'), tokenExpiresAt: new Date(Date.now() + 3 * 86_400_000),
      partner: { ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)), legalName: dto.legalName, email: dto.email, country: dto.country, creditLimit: (creditLimit ?? 0).toString() } as never,
      contacts: contacts ? normalizeContacts(contacts).map(({ id: _id, ...c }) => ({ ...c, phone: c.phone ?? undefined, email: c.email ?? undefined })) : undefined,
      admin: { email: adminEmail, firstName: adminFirstName, lastName: adminLastName },
    });
    const setupLink = `${(process.env.B2B_PORTAL_URL || 'http://localhost:3000').replace(/\/$/, '')}/b2b/reset-password?token=${encodeURIComponent(token)}`;
    void sendMail({
      to: adminEmail, subject: 'Your partner portal account is ready',
      html: `<p>Hello ${adminFirstName.replace(/[<>&"']/g, '')},</p><p>An account for <strong>${dto.legalName.replace(/[<>&"']/g, '')}</strong> has been created. Choose your password here (link valid for 3 days):</p><p><a href="${setupLink}">Set my password</a></p>`,
    });
    return { ...result, setupLink };
  }

  async listPartners(dto: ListPartnersQueryDtoType) {
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    const q = dto.q;
    const where: Prisma.B2BPartnerWhereInput = {
      deletedAt: null,
      ...(dto.status ? { status: dto.status } : {}),
      ...(q
        ? {
            OR: [
              { legalName: { contains: q, mode: 'insensitive' } },
              { tradeName: { contains: q, mode: 'insensitive' } },
              { partnerCode: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
              { taxOrRegNumber: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const { items, total } = await this.repository.listPartners(where, pagination.skip, pagination.take);
    const rows = items.map(({ kycDocuments, walletBalance: _w, creditUsed: _u, creditAlertSentAt: _a, deletedAt: _d, ...p }) => ({
      ...p,
      kyc: { total: kycDocuments.length, verified: kycDocuments.filter((d) => d.isVerified).length },
    }));
    return PaginationDto.create({ items: rows, page: pagination.page, perPage: pagination.perPage, total });
  }

  async getPartner(id: string) {
    const partner = await this.repository.findPartnerDetail(id);
    if (!partner) throw new ApiError(404, 'Partner not found');
    const { users, contacts, ...rest } = partner;
    return { ...toPartnerView(rest), users, contacts };
  }

  async saveContacts(partnerId: string, adminId: string, dto: SaveContactsDtoType) {
    if (!(await this.repository.findPartnerCore(partnerId))) throw new ApiError(404, 'Partner not found');
    const rows = normalizeContacts(dto.contacts);
    try {
      return await this.repository.saveContacts(partnerId, rows, buildAuditEntry({
        actorType: 'admin', actorId: adminId, action: 'partner.contacts_saved', title: 'Agency contacts saved', category: 'b2b_partner', categoryId: partnerId,
        data: { count: rows.length },
      }));
    } catch (e) {
      if ((e as { unknownContact?: boolean }).unknownContact) throw new ApiError(404, 'Contact not found for this agency');
      throw e;
    }
  }

  // ── KYC ───────────────────────────────────────────────────────────────────

  async reviewDocument(partnerId: string, adminId: string, dto: ReviewKycDtoType) {
    const doc = await this.repository.findDocument(partnerId, dto.documentId);
    if (!doc) throw new ApiError(404, 'Document not found');

    const verify = dto.action === 'VERIFY';
    return this.repository.reviewDocument(
      partnerId,
      doc.id,
      { isVerified: verify, verifiedAt: verify ? new Date() : null, notes: dto.notes ?? null },
      buildAuditEntry({
        actorType: 'admin', actorId: adminId,
        action: verify ? 'partner.kyc_document_verified' : 'partner.kyc_document_rejected',
        title: verify ? 'KYC document verified' : 'KYC document rejected',
        category: 'b2b_partner', categoryId: partnerId,
        data: { documentId: doc.id, docType: doc.docType, notes: dto.notes ?? null },
      }),
    );
  }

  /** Staff upload on an agency's behalf (any status). Stored unverified; staff verify it explicitly. */
  async addDocuments(partnerId: string, adminId: string, dto: UploadKycDocumentDtoType, files: Express.Multer.File[]) {
    if (files.length === 0) throw new ApiError(400, 'At least one document file is required');
    if (files.length !== dto.docTypes.length) throw new ApiError(400, 'Provide one docTypes entry for each uploaded document file');
    if (!(await this.repository.findPartnerCore(partnerId))) throw new ApiError(404, 'Partner not found');

    const stored = await Promise.all(files.map((f) => this.storage.save(partnerId, f)));
    try {
      return await this.repository.addDocuments(
        partnerId,
        stored.map((s, i) => ({ docType: dto.docTypes[i] as string, ...s })),
        (created) => buildAuditEntry({
          actorType: 'admin', actorId: adminId, action: 'partner.kyc_uploaded_by_staff', title: 'KYC documents uploaded by staff',
          category: 'b2b_partner', categoryId: partnerId,
          data: { documentIds: created.map((c) => c.id), docTypes: created.map((c) => c.docType) } satisfies Prisma.InputJsonValue,
        }),
      );
    } catch (err) {
      await this.storage.removeQuietly(stored.map((s) => s.fileUrl));
      throw err;
    }
  }

  /** Change a document's type and/or replace its file. A replaced file is a different document, so verification and any rejection note are cleared. */
  async updateDocument(partnerId: string, docId: string, adminId: string, dto: UpdateKycDocumentDtoType, file?: Express.Multer.File) {
    const doc = await this.repository.findDocument(partnerId, docId);
    if (!doc) throw new ApiError(404, 'Document not found');
    if (!file && (dto.docType === undefined || dto.docType === doc.docType)) throw new ApiError(400, 'Provide a new file or a different document type');

    const stored = file ? await this.storage.save(partnerId, file) : null;
    const data: Prisma.B2BKycDocumentUncheckedUpdateInput = {
      ...(dto.docType !== undefined ? { docType: dto.docType } : {}),
      ...(stored ? { fileUrl: stored.fileUrl, fileName: stored.fileName, isVerified: false, verifiedAt: null, notes: null } : {}),
    };
    try {
      const updated = await this.repository.updateDocument(
        doc.id,
        data,
        buildAuditEntry({
          actorType: 'admin', actorId: adminId, action: 'partner.kyc_document_updated', title: 'KYC document updated by staff',
          category: 'b2b_partner', categoryId: partnerId,
          data: { documentId: doc.id, previousDocType: doc.docType, docType: dto.docType ?? doc.docType, fileReplaced: !!stored },
        }),
      );
      if (stored) await this.storage.removeQuietly([doc.fileUrl]);
      return updated;
    } catch (err) {
      if (stored) await this.storage.removeQuietly([stored.fileUrl]);
      throw err;
    }
  }

  async getKycFile(partnerId: string, docId: string) {
    const doc = await this.repository.findDocument(partnerId, docId);
    if (!doc) throw new ApiError(404, 'Document not found');
    return { absolutePath: this.storage.resolve(doc.fileUrl), fileName: doc.fileName ?? 'document' };
  }

  // ── Decision ──────────────────────────────────────────────────────────────

  async decide(partnerId: string, adminId: string, dto: PartnerDecisionDtoType) {
    const partner = await this.repository.findPartnerCore(partnerId);
    if (!partner) throw new ApiError(404, 'Partner not found');

    const data: Prisma.B2BPartnerUncheckedUpdateManyInput = {};
    const audit: Prisma.ActivityLogUncheckedCreateInput[] = [];
    const log = (action: Parameters<typeof buildAuditEntry>[0]['action'], title: string, d: Prisma.InputJsonValue) =>
      audit.push(buildAuditEntry({ actorType: 'admin', actorId: adminId, action, title, category: 'b2b_partner', categoryId: partnerId, data: d }));

    // Status
    const firstActivation = dto.status === 'ACTIVE' && !partner.kycVerifiedAt;
    if (dto.status) {
      if (dto.status === partner.status) throw new ApiError(409, `Partner is already ${partner.status}`);
      if (!TRANSITIONS[partner.status].includes(dto.status)) {
        throw new ApiError(409, `Cannot change partner from ${partner.status} to ${dto.status}`);
      }
      data.status = dto.status;
      if (dto.status === 'ACTIVE') {
        if (firstActivation && (await this.repository.countVerifiedDocuments(partnerId)) === 0) {
          throw new ApiError(409, 'Verify at least one KYC document before approving this partner');
        }
        data.rejectionReason = null;
        if (firstActivation) {
          data.kycVerifiedAt = new Date();
          data.kycVerifiedById = adminId;
        }
      } else {
        data.rejectionReason = dto.rejectionReason || null;
      }
      log('partner.status_changed', `Partner status ${partner.status} → ${dto.status}`, {
        from: partner.status, to: dto.status, reason: dto.rejectionReason ?? null,
      });
    } else if (dto.rejectionReason !== undefined) {
      throw new ApiError(400, 'rejectionReason only applies together with a REJECTED or SUSPENDED status');
    }

    // Credit limit — only changes when given explicitly.
    const creditLimit = dto.creditLimit !== undefined ? new Prisma.Decimal(dto.creditLimit) : undefined;
    if (creditLimit) {
      if (creditLimit.lessThan(partner.creditUsed)) {
        throw new ApiError(409, 'Credit limit cannot be lower than the credit already in use');
      }
      if (!creditLimit.equals(partner.creditLimit)) {
        data.creditLimit = creditLimit;
        // Re-arm the 80% alert when a bigger limit drops utilization back under the threshold.
        if (creditLimit.gt(partner.creditLimit) && !creditLimit.isZero() && partner.creditUsed.dividedBy(creditLimit).lt(0.8)) data.creditAlertSentAt = null;
        log('partner.credit_updated', 'Partner credit limit updated', { from: partner.creditLimit.toString(), to: creditLimit.toString() });
      }
    }

    // Currency — no FX handling yet, so it is frozen once money has moved.
    if (dto.currency && dto.currency !== partner.currency) {
      if (!partner.walletBalance.isZero() || !partner.creditUsed.isZero()) {
        throw new ApiError(409, 'Currency cannot be changed while the wallet balance or credit in use is non-zero');
      }
      data.currency = dto.currency;
      log('partner.credit_updated', 'Partner currency updated', { currencyFrom: partner.currency, currencyTo: dto.currency });
    }

    if (Object.keys(data).length === 0) throw new ApiError(409, 'No changes to apply');

    const plan: DecisionPlan = { expectedStatus: partner.status, data, audit };
    if (!(await this.repository.applyDecision(partnerId, plan))) {
      throw new ApiError(409, 'Partner was modified by someone else. Reload and try again.');
    }
    return this.getPartner(partnerId);
  }
}
