import { Prisma, B2BPartnerStatus } from '@prisma/client';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { B2BAdminRepository, CurrencyLocks, DecisionPlan } from './b2b-admin.repository';
import { KycStorage } from '../b2b-common/b2b-kyc-storage';
import { buildAuditEntry } from '../b2b-common/b2b-audit';
import { toPartnerView } from '../b2b-common/b2b-partner.mapper';
import bcrypt from 'bcrypt';
import { randomBytes, randomUUID } from 'crypto';
import { sendMail } from '../../lib/mail';
import { b2bPortalLink } from '../../config/portal';
import { formatEmailDate, renderEmail } from '../../lib/email-template';
import { generateTemporaryPassword, TEMP_PASSWORD_TTL_MS } from '../../common/utils/temporary-password';
import type { UploadKycDocumentDtoType } from '../b2b-onboarding/dto';
import type { ContactPersonDtoType, SaveContactsDtoType, CreatePartnerDtoType, UpdatePartnerDtoType, UpdatePartnerUserDtoType, ListPartnersQueryDtoType, ReviewKycDtoType, UpdateKycDocumentDtoType, PartnerDecisionDtoType } from './dto';

/** Exactly one primary contact (the first, if none is marked); empty strings become null. */
const normalizeContacts = (list: ContactPersonDtoType[]) => {
  const primaries = list.filter((c) => c.isPrimary);
  if (primaries.length > 1) throw new ApiError(400, 'Only one contact can be primary');
  const idx = primaries[0] ? list.indexOf(primaries[0]) : 0;
  return list.map((c, i) => ({ id: c.id, name: c.name, designation: c.designation, phone: c.phone || null, email: c.email || null, isPrimary: i === idx }));
};

// from → allowed targets. A partner that was never KYC-verified must have a verified document before activation.
const TRANSITIONS: Record<B2BPartnerStatus, B2BPartnerStatus[]> = {
  ACTIVE: ['SUSPENDED'],
  SUSPENDED: ['ACTIVE'],
};

/** Unpaid bookings and unverified receipts keep their currency, so changing the agency's would leave them unpayable. */
export const assertCurrencyFree = ({ walletBalance, unpaidBookings, pendingProofs }: CurrencyLocks): void => {
  if (!walletBalance.isZero()) throw new ApiError(409, 'Currency cannot be changed while the wallet balance is non-zero');
  if (unpaidBookings > 0) throw new ApiError(409, `Currency cannot be changed while the agency has unpaid bookings (${unpaidBookings})`);
  if (pendingProofs > 0) throw new ApiError(409, `Currency cannot be changed while payment receipts are waiting for verification (${pendingProofs})`);
};

export class B2BAdminService {
  constructor(
    private repository: B2BAdminRepository,
    private storage: KycStorage,
  ) {}

  // ── Partners ──────────────────────────────────────────────────────────────

  /**
   * Staff create an agency directly (existing partners, offline onboarding): it starts ACTIVE. Its first admin gets a
   * system-generated temporary password (valid 72 hours) by email together with their login email, and must choose
   * their own password at first sign-in (enforced by the API, not just the portal UI). The temporary password is
   * returned to staff only when the email could not be sent, so it is never shown when it isn't needed.
   */
  async createPartner(adminId: string, dto: CreatePartnerDtoType) {
    if (await this.repository.findUserByEmail(dto.adminEmail)) throw new ApiError(409, 'An account with this email already exists');
    if (dto.taxOrRegNumber && (await this.repository.findPartnerByTaxNumber(dto.taxOrRegNumber))) throw new ApiError(409, 'A partner with this tax / registration number already exists');
    const role = await this.repository.ensurePartnerRole();

    const temporaryPassword = generateTemporaryPassword();
    const tempPasswordExpiresAt = new Date(Date.now() + TEMP_PASSWORD_TTL_MS);
    const { adminFirstName, adminLastName, adminEmail, contacts, ...rest } = dto;
    const code = `JT-${Array.from(randomBytes(8), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')}`;
    const result = await this.repository.createActivePartner({
      partnerId: randomUUID(), partnerCode: code, roleId: role.id, adminId,
      passwordHash: await bcrypt.hash(temporaryPassword, 12),
      tempPasswordExpiresAt,
      partner: { ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)), legalName: dto.legalName, email: dto.email, country: dto.country } as never,
      contacts: contacts ? normalizeContacts(contacts).map(({ id: _id, ...c }) => ({ ...c, phone: c.phone ?? undefined, email: c.email ?? undefined })) : undefined,
      admin: { email: adminEmail, firstName: adminFirstName, lastName: adminLastName },
    });

    const loginUrl = b2bPortalLink('/b2b/login');
    const emailed = await this.sendWelcomeEmail({
      to: adminEmail, firstName: adminFirstName, agencyName: dto.tradeName || dto.legalName, loginUrl, temporaryPassword, expiresAt: tempPasswordExpiresAt,
    });
    return {
      ...result,
      credentials: {
        loginEmail: adminEmail,
        loginUrl,
        expiresAt: tempPasswordExpiresAt,
        emailed,
        ...(emailed ? {} : { temporaryPassword }),
      },
    };
  }

  /** Best-effort welcome email with the temporary password; resolves false when it could not be handed to SMTP. */
  private async sendWelcomeEmail(p: { to: string; firstName: string; agencyName: string; loginUrl: string; temporaryPassword: string; expiresAt: Date }): Promise<boolean> {
    try {
      const subject = 'Your partner portal login details';
      const expiresOn = `${formatEmailDate(p.expiresAt)}, ${p.expiresAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`;
      return await sendMail({
        to: p.to,
        subject,
        html: renderEmail('b2b-partner-welcome', {
          subject, preheader: `Your login details for the ${p.agencyName} partner portal account.`,
          firstName: p.firstName, agencyName: p.agencyName, email: p.to, loginUrl: p.loginUrl, temporaryPassword: p.temporaryPassword, expiresOn,
        }),
      });
    } catch (err) {
      console.error('b2b-admin: partner welcome email failed', { to: p.to, err });
      return false;
    }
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
    const rows = items.map(({ kycDocuments, walletBalance: _w, deletedAt: _d, ...p }) => ({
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

  /** Staff correct an agency's business details (only the fields sent change). */
  async updatePartner(partnerId: string, adminId: string, dto: UpdatePartnerDtoType) {
    const before = await this.repository.findPartnerDetail(partnerId);
    if (!before) throw new ApiError(404, 'Partner not found');
    if (dto.taxOrRegNumber && (await this.repository.findPartnerByTaxNumber(dto.taxOrRegNumber, partnerId))) {
      throw new ApiError(409, 'A partner with this tax / registration number already exists');
    }
    const data = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) as Prisma.B2BPartnerUncheckedUpdateInput;
    const changed = Object.keys(data).filter((k) => (before as Record<string, unknown>)[k] !== (data as Record<string, unknown>)[k]);
    if (changed.length > 0) {
      await this.repository.updatePartnerDetails(partnerId, data, buildAuditEntry({
        actorType: 'admin', actorId: adminId, action: 'partner.details_updated', title: 'Agency details updated', category: 'b2b_partner', categoryId: partnerId,
        data: { fields: changed, from: Object.fromEntries(changed.map((k) => [k, (before as Record<string, unknown>)[k] ?? null])), to: Object.fromEntries(changed.map((k) => [k, (data as Record<string, unknown>)[k] ?? null])) },
      }));
    }
    return this.getPartner(partnerId);
  }

  /**
   * Staff correct a portal user's name or login email. The user signs in with the new email from then on; their
   * password is unchanged, so after fixing a mistyped email staff send a password reset link to the new address.
   */
  async updatePartnerUser(partnerId: string, userId: string, adminId: string, dto: UpdatePartnerUserDtoType) {
    const user = await this.repository.findPartnerUser(partnerId, userId);
    if (!user) throw new ApiError(404, 'User not found for this agency');
    if (dto.email && dto.email.toLowerCase() !== user.email.toLowerCase() && (await this.repository.findOtherUserByEmail(dto.email, userId))) {
      throw new ApiError(409, 'An account with this email already exists');
    }
    const data = Object.fromEntries(Object.entries(dto).filter(([k, v]) => v !== undefined && v !== (user as Record<string, unknown>)[k])) as Record<string, string>;
    if (Object.keys(data).length === 0) return (await this.getPartner(partnerId)).users.find((u) => u.id === userId);
    return this.repository.updatePartnerUser(userId, data, buildAuditEntry({
      actorType: 'admin', actorId: adminId, action: 'partner.user_updated', title: data.email ? 'Portal user login email changed' : 'Portal user updated', category: 'b2b_partner', categoryId: partnerId,
      data: { userId, from: Object.fromEntries(Object.keys(data).map((k) => [k, (user as Record<string, unknown>)[k] ?? null])), to: data },
    }));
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
      throw new ApiError(400, 'rejectionReason only applies together with a SUSPENDED status');
    }

    // Currency — no FX handling, so it is frozen while any money is open in it (checked in applyDecision).
    if (dto.currency && dto.currency !== partner.currency) {
      data.currency = dto.currency;
      log('partner.currency_updated', 'Partner currency updated', { currencyFrom: partner.currency, currencyTo: dto.currency });
    }

    if (Object.keys(data).length === 0) throw new ApiError(409, 'No changes to apply');

    const plan: DecisionPlan = { expectedStatus: partner.status, data, audit };
    if (!(await this.repository.applyDecision(partnerId, plan, assertCurrencyFree))) {
      throw new ApiError(409, 'Partner was modified by someone else. Reload and try again.');
    }
    return this.getPartner(partnerId);
  }
}
