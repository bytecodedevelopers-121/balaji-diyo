import { Prisma } from '@prisma/client';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { buildAuditEntry } from '../b2b-common/b2b-audit';
import { KycStorage } from '../b2b-common/b2b-kyc-storage';
import { B2BFinanceRepository } from '../b2b-finance/b2b-finance.repository';
import { B2BTravellerRepository } from './b2b-traveller.repository';
import { hasIdentityDoc, maskId, travellerIssues } from './traveller.rules';
import type { ClientsQueryDtoType, UpdateTravellerDtoType, UploadDocumentDtoType } from './dto';

/** Anything still open can be completed; a finished or cancelled booking is read-only. */
const EDITABLE = new Set(['PENDING_APPROVAL', 'CHANGES_REQUESTED', 'CONFIRMED', 'AMENDMENT_REQUESTED']);
const MAX_DOCS_PER_TRAVELLER = 12;

export class B2BTravellerService {
  constructor(private repository: B2BTravellerRepository, private finance: B2BFinanceRepository, private storage: KycStorage) {}

  /** The booking or custom request a document belongs to. */
  private async documentBooking(partnerId: string | null, id: string, owner?: string) {
    const b = await this.repository.findBooking(id, partnerId, owner);
    if (b) return { ...b, custom: false };
    const c = await this.repository.findCustomBooking(id, partnerId, owner);
    if (!c) throw new ApiError(404, 'Booking not found');
    return { ...c, custom: true };
  }

  private assertOpen(b: { b2bStatus: string | null; startDate: Date }): void {
    if (!EDITABLE.has(b.b2bStatus ?? '')) throw new ApiError(409, 'This booking is closed; pilgrim details can no longer be changed');
    if (b.startDate.getTime() < Date.now() - 86_400_000) throw new ApiError(409, 'The departure date has passed');
  }

  private async editableBooking(partnerId: string, bookingId: string, owner?: string) {
    const b = await this.repository.findBooking(bookingId, partnerId, owner);
    if (!b) throw new ApiError(404, 'Booking not found');
    this.assertOpen(b);
    return b;
  }

  async updateTraveller(partnerId: string, userId: string, bookingId: string, travellerId: string, dto: UpdateTravellerDtoType, owner?: string) {
    const b = await this.editableBooking(partnerId, bookingId, owner);
    const current = await this.repository.findTraveller(bookingId, travellerId);
    if (!current) throw new ApiError(404, 'Traveller not found');

    const merged = {
      nationality: dto.nationality ?? current.nationality,
      dateOfBirth: dto.dateOfBirth === undefined ? current.dateOfBirth : dto.dateOfBirth,
      passportNo: dto.passportNo === undefined ? current.passportNo : dto.passportNo || null,
      passportExpiry: dto.passportExpiry === undefined ? current.passportExpiry : dto.passportExpiry,
      idType: dto.idType === undefined ? current.idType : dto.idType,
    };
    const blocker = travellerIssues(merged, { endDate: b.endDate, packageTitle: b.package?.title ?? '' }).find((x) => x.severity === 'blocker');
    if (blocker) throw new ApiError(422, blocker.message);

    const data: Prisma.TravellerUncheckedUpdateInput = {
      ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
      ...(dto.gender !== undefined ? { gender: dto.gender || null } : {}),
      ...(dto.email !== undefined ? { email: dto.email } : {}),
      ...(dto.dateOfBirth !== undefined ? { dateOfBirth: dto.dateOfBirth } : {}),
      ...(dto.nationality !== undefined ? { nationality: dto.nationality } : {}),
      ...(dto.countryCode !== undefined ? { countryCode: dto.countryCode } : {}),
      ...(dto.mobileNumber !== undefined ? { mobileNumber: dto.mobileNumber || null } : {}),
      ...(dto.passportNo !== undefined ? { passportNo: dto.passportNo || null } : {}),
      ...(dto.passportExpiry !== undefined ? { passportExpiry: dto.passportExpiry } : {}),
      ...(dto.idType !== undefined ? { idType: dto.idType } : {}),
      ...(dto.emergencyContact !== undefined ? { emergencyContact: dto.emergencyContact || null } : {}),
      ...(dto.dietary !== undefined ? { dietary: dto.dietary || null } : {}),
    };
    await this.repository.updateTraveller(bookingId, travellerId, current.isLead, data);
    // Field names only — never the values (passport numbers, dates of birth).
    await this.finance.writeAudit(buildAuditEntry({
      actorType: 'user', actorId: userId, action: 'traveller.updated', title: 'Pilgrim details updated', category: 'b2b_booking', categoryId: bookingId,
      data: { partnerId, travellerId, fields: Object.keys(dto) },
    }));
    return { id: travellerId };
  }

  async uploadDocument(partnerId: string, userId: string, bookingId: string, travellerId: string, { docType, name }: UploadDocumentDtoType, file: Express.Multer.File | undefined, owner?: string) {
    if (!file) throw new ApiError(400, 'Attach a file');
    const b = await this.documentBooking(partnerId, bookingId, owner);
    this.assertOpen(b);
    const t = b.custom ? await this.repository.findCustomTraveller(bookingId, travellerId) : await this.repository.findTraveller(bookingId, travellerId);
    if (!t) throw new ApiError(404, 'Traveller not found');
    if ((await this.repository.countDocuments(travellerId)) >= MAX_DOCS_PER_TRAVELLER) throw new ApiError(409, `A traveller can have at most ${MAX_DOCS_PER_TRAVELLER} documents`);

    const stored = docType === 'OTHER' ? await this.storage.saveAnyType(partnerId, file) : await this.storage.save(partnerId, file);
    try {
      // One current file per type (except OTHER): uploading again replaces the old one.
      const old = docType === 'OTHER' ? [] : await this.repository.findDocumentsOfType(travellerId, docType);
      const doc = await this.repository.createDocument({ ...(b.custom ? { customTravellerId: travellerId } : { travellerId }), bookingId, partnerId, docType, name, fileUrl: stored.fileUrl, fileName: stored.fileName, uploadedById: userId });
      if (old.length > 0) {
        await this.repository.deleteDocuments(old.map((o) => o.id));
        await this.storage.removeQuietly(old.map((o) => o.fileUrl));
      }
      await this.finance.writeAudit(buildAuditEntry({
        actorType: 'user', actorId: userId, action: 'traveller.document_uploaded', title: 'Pilgrim document uploaded', category: 'b2b_booking', categoryId: bookingId,
        data: { partnerId, travellerId, docType, documentId: doc.id },
      }));
      return { ...doc, travellerId };
    } catch (e) {
      await this.storage.removeQuietly([stored.fileUrl]);
      throw e;
    }
  }

  async deleteDocument(partnerId: string, userId: string, bookingId: string, travellerId: string, docId: string, owner?: string): Promise<void> {
    const b = await this.documentBooking(partnerId, bookingId, owner);
    this.assertOpen(b);
    const doc = await this.repository.findDocument(docId, travellerId, bookingId);
    if (!doc || doc.partnerId !== partnerId) throw new ApiError(404, 'Document not found');
    // The compulsory document can be replaced (upload the same type again) but not taken away.
    const t = b.custom ? await this.repository.findCustomTraveller(bookingId, travellerId) : await this.repository.findTraveller(bookingId, travellerId);
    const all = await this.repository.documentTypes(travellerId);
    const title = b.package?.title ?? '';
    if (t && hasIdentityDoc(t, title, all.map((d) => d.docType)) && !hasIdentityDoc(t, title, all.filter((d) => d.id !== docId).map((d) => d.docType))) {
      throw new ApiError(409, 'This document is required. Upload a new one to replace it.');
    }
    await this.repository.deleteDocuments([doc.id]);
    await this.storage.removeQuietly([doc.fileUrl]);
    await this.finance.writeAudit(buildAuditEntry({
      actorType: 'user', actorId: userId, action: 'traveller.document_deleted', title: 'Pilgrim document removed', category: 'b2b_booking', categoryId: bookingId,
      data: { partnerId, travellerId, docType: doc.docType },
    }));
  }

  /** `partnerId` null = staff, who may open any agency's document. */
  async getDocumentFile(partnerId: string | null, bookingId: string, travellerId: string, docId: string, owner?: string) {
    await this.documentBooking(partnerId, bookingId, owner);
    const doc = await this.repository.findDocument(docId, travellerId, bookingId);
    if (!doc) throw new ApiError(404, 'Document not found');
    return { absolutePath: this.storage.resolve(doc.fileUrl), fileName: doc.fileName };
  }

  // ── clients: the pilgrims an agency has booked before, reusable on new bookings ──────────────
  // Clients are derived from booking travellers (grouped by name + passport/email). Archive / restore / permanent
  // delete only change whether a client shows in the agency's list; booking records are never altered.

  private clientRowsFor = async (partnerId: string, travellerId: string, owner?: string) => {
    const t = await this.repository.findClient(partnerId, travellerId, owner);
    if (!t) throw new ApiError(404, 'Client not found');
    const key = clientKey(t);
    const rows = (await this.repository.findRowsByName(partnerId, t.fullName, owner)).filter((r) => clientKey(r) === key);
    return { key, rows: rows.length > 0 ? rows : [], head: t };
  };

  async listClients(partnerId: string, query: ClientsQueryDtoType, owner?: string) {
    const pagination = new PaginationQueryDto({ page: query.page, perPage: query.perPage });
    const [rows, states] = await Promise.all([this.repository.findClientRows(partnerId, query.q?.trim() || undefined, owner), this.repository.clientStates(partnerId)]);
    const state = new Map(states.map((s) => [s.clientKey, s.status]));
    const byKey = new Map<string, { latest: (typeof rows)[number]; trips: number; last: Date; key: string }>();
    for (const r of rows) {
      const key = clientKey(r);
      const hit = byKey.get(key);
      if (!hit) byKey.set(key, { latest: r, trips: 1, last: r.booking.startDate, key });
      else { hit.trips += 1; if (r.booking.startDate > hit.last) hit.last = r.booking.startDate; }
    }
    const soon = Date.now() + 183 * 86_400_000;
    const all = [...byKey.values()]
      .filter((c) => (query.status === 'ARCHIVED' ? state.get(c.key) === 'ARCHIVED' : !state.has(c.key)))
      .map(({ latest: t, trips, last }) => ({
        id: t.id, fullName: t.fullName, email: t.email, mobileNumber: t.mobileNumber, nationality: t.nationality, idType: t.idType,
        idMasked: maskId(t.passportNo), passportExpiry: t.passportExpiry, passportExpiringSoon: !!t.passportExpiry && t.passportExpiry.getTime() < soon,
        trips, lastTrip: { title: t.booking.package?.title ?? null, startDate: last },
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    const items = all.slice(pagination.skip, pagination.skip + pagination.take);
    return PaginationDto.create({ items, page: pagination.page, perPage: pagination.perPage, total: all.length });
  }

  /** Full details of one saved pilgrim (pre-fills a new booking; also feeds the client page). Another agency's id is indistinguishable from a missing one. */
  async getClient(partnerId: string, travellerId: string, owner?: string) {
    const { key, rows, head: t } = await this.clientRowsFor(partnerId, travellerId, owner);
    const state = await this.repository.clientState(partnerId, key);
    if (state?.status === 'DELETED') throw new ApiError(404, 'Client not found');
    return {
      id: t.id, status: state?.status === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE',
      fullName: t.fullName, gender: t.gender, email: t.email, dateOfBirth: t.dateOfBirth, nationality: t.nationality, countryCode: t.countryCode, mobileNumber: t.mobileNumber,
      passportNo: t.passportNo, passportExpiry: t.passportExpiry, idType: t.idType, emergencyContact: t.emergencyContact, dietary: t.dietary,
      trips: rows.map((r) => ({ bookingId: r.booking.id, reference: `BA-${r.booking.bookingNumber}`, packageTitle: r.booking.package?.title ?? null, startDate: r.booking.startDate, status: r.booking.b2bStatus })),
      canArchive: !rows.some((r) => this.isOpen(r.booking)),
    };
  }

  private isOpen = (b: { b2bStatus: string | null; startDate: Date }) => EDITABLE.has(b.b2bStatus ?? '') && b.startDate.getTime() >= Date.now() - 86_400_000;

  /** Applies the change to this pilgrim's rows on bookings that are still open; closed bookings keep what was booked. */
  async updateClient(partnerId: string, userId: string, travellerId: string, dto: UpdateTravellerDtoType, owner?: string) {
    const { rows } = await this.clientRowsFor(partnerId, travellerId, owner);
    const open = rows.filter((r) => this.isOpen(r.booking));
    if (open.length === 0) throw new ApiError(409, 'This client has no open booking. Details on past bookings are kept as booked.');
    for (const r of open) await this.updateTraveller(partnerId, userId, r.booking.id, r.id, dto, owner);
    return { updated: open.length };
  }

  async archiveClient(partnerId: string, userId: string, travellerId: string, owner?: string) {
    const { key, rows } = await this.clientRowsFor(partnerId, travellerId, owner);
    if ((await this.repository.clientState(partnerId, key))?.status === 'DELETED') throw new ApiError(404, 'Client not found');
    if (rows.some((r) => this.isOpen(r.booking))) throw new ApiError(409, 'This client is on an open booking and cannot be archived yet');
    await this.repository.setClientState(partnerId, key, 'ARCHIVED', userId);
    await this.audit(userId, 'client.archived', 'Client archived', partnerId, travellerId);
    return { id: travellerId, status: 'ARCHIVED' };
  }

  async restoreClient(partnerId: string, userId: string, travellerId: string, owner?: string) {
    const { key } = await this.clientRowsFor(partnerId, travellerId, owner);
    if ((await this.repository.clientState(partnerId, key))?.status !== 'ARCHIVED') throw new ApiError(409, 'This client is not archived');
    await this.repository.clearClientState(partnerId, key);
    await this.audit(userId, 'client.restored', 'Client restored', partnerId, travellerId);
    return { id: travellerId, status: 'ACTIVE' };
  }

  /** Only an archived client can be deleted; they disappear from every list for good. Past bookings are untouched. */
  async deleteClient(partnerId: string, userId: string, travellerId: string, owner?: string) {
    const { key } = await this.clientRowsFor(partnerId, travellerId, owner);
    if ((await this.repository.clientState(partnerId, key))?.status !== 'ARCHIVED') throw new ApiError(409, 'Archive the client first, then delete');
    await this.repository.setClientState(partnerId, key, 'DELETED', userId);
    await this.audit(userId, 'client.deleted', 'Client permanently deleted', partnerId, travellerId);
  }

  private audit(userId: string, action: 'client.archived' | 'client.restored' | 'client.deleted', title: string, partnerId: string, travellerId: string) {
    return this.finance.writeAudit(buildAuditEntry({ actorType: 'user', actorId: userId, action, title, category: 'b2b_client', categoryId: travellerId, data: { partnerId } }));
  }
}

const clientKey = (t: { fullName: string; passportNo: string | null; email: string }): string => `${t.fullName.trim().toLowerCase()}|${(t.passportNo ?? t.email).trim().toLowerCase()}`;
