import { Prisma } from '@prisma/client';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { buildAuditEntry } from '../b2b-common/b2b-audit';
import { KycStorage } from '../b2b-common/b2b-kyc-storage';
import { B2BFinanceRepository } from '../b2b-finance/b2b-finance.repository';
import { B2BTravellerRepository } from './b2b-traveller.repository';
import { maskId, travellerIssues } from './traveller.rules';
import type { ClientsQueryDtoType, UpdateTravellerDtoType } from './dto';
import type { B2BTravellerDocType } from '@prisma/client';

/** Anything still open can be completed; a finished or cancelled booking is read-only. */
const EDITABLE = new Set(['PENDING_APPROVAL', 'CHANGES_REQUESTED', 'PENDING_PAYMENT', 'CONFIRMED', 'AMENDMENT_REQUESTED']);
const MAX_DOCS_PER_TRAVELLER = 12;

export class B2BTravellerService {
  constructor(private repository: B2BTravellerRepository, private finance: B2BFinanceRepository, private storage: KycStorage) {}

  private async editableBooking(partnerId: string, bookingId: string, owner?: string) {
    const b = await this.repository.findBooking(bookingId, partnerId, owner);
    if (!b) throw new ApiError(404, 'Booking not found');
    if (!EDITABLE.has(b.b2bStatus ?? '')) throw new ApiError(409, 'This booking is closed; pilgrim details can no longer be changed');
    if (b.startDate.getTime() < Date.now() - 86_400_000) throw new ApiError(409, 'The departure date has passed');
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

  async uploadDocument(partnerId: string, userId: string, bookingId: string, travellerId: string, docType: B2BTravellerDocType, file: Express.Multer.File | undefined, owner?: string) {
    if (!file) throw new ApiError(400, 'Attach a file (PDF, JPG, PNG or WebP)');
    await this.editableBooking(partnerId, bookingId, owner);
    const t = await this.repository.findTraveller(bookingId, travellerId);
    if (!t) throw new ApiError(404, 'Traveller not found');
    if ((await this.repository.countDocuments(travellerId)) >= MAX_DOCS_PER_TRAVELLER) throw new ApiError(409, `A traveller can have at most ${MAX_DOCS_PER_TRAVELLER} documents`);

    const stored = await this.storage.save(partnerId, file);
    try {
      // One current file per type (except OTHER): uploading again replaces the old one.
      const old = docType === 'OTHER' ? [] : await this.repository.findDocumentsOfType(travellerId, docType);
      const doc = await this.repository.createDocument({ travellerId, bookingId, partnerId, docType, fileUrl: stored.fileUrl, fileName: stored.fileName, uploadedById: userId });
      if (old.length > 0) {
        await this.repository.deleteDocuments(old.map((o) => o.id));
        await this.storage.removeQuietly(old.map((o) => o.fileUrl));
      }
      await this.finance.writeAudit(buildAuditEntry({
        actorType: 'user', actorId: userId, action: 'traveller.document_uploaded', title: 'Pilgrim document uploaded', category: 'b2b_booking', categoryId: bookingId,
        data: { partnerId, travellerId, docType, documentId: doc.id },
      }));
      return doc;
    } catch (e) {
      await this.storage.removeQuietly([stored.fileUrl]);
      throw e;
    }
  }

  async deleteDocument(partnerId: string, userId: string, bookingId: string, travellerId: string, docId: string, owner?: string): Promise<void> {
    await this.editableBooking(partnerId, bookingId, owner);
    const doc = await this.repository.findDocument(docId, travellerId, bookingId);
    if (!doc || doc.partnerId !== partnerId) throw new ApiError(404, 'Document not found');
    await this.repository.deleteDocuments([doc.id]);
    await this.storage.removeQuietly([doc.fileUrl]);
    await this.finance.writeAudit(buildAuditEntry({
      actorType: 'user', actorId: userId, action: 'traveller.document_deleted', title: 'Pilgrim document removed', category: 'b2b_booking', categoryId: bookingId,
      data: { partnerId, travellerId, docType: doc.docType },
    }));
  }

  /** `partnerId` null = staff, who may open any agency's document. */
  async getDocumentFile(partnerId: string | null, bookingId: string, travellerId: string, docId: string, owner?: string) {
    const b = await this.repository.findBooking(bookingId, partnerId, owner);
    if (!b) throw new ApiError(404, 'Booking not found');
    const doc = await this.repository.findDocument(docId, travellerId, bookingId);
    if (!doc) throw new ApiError(404, 'Document not found');
    return { absolutePath: this.storage.resolve(doc.fileUrl), fileName: doc.fileName };
  }

  // ── clients: the pilgrims an agency has booked before, reusable on new bookings ──────────────

  async listClients(partnerId: string, query: ClientsQueryDtoType, owner?: string) {
    const pagination = new PaginationQueryDto({ page: query.page, perPage: query.perPage });
    const rows = await this.repository.findClientRows(partnerId, query.q?.trim() || undefined, owner);
    const byKey = new Map<string, { latest: (typeof rows)[number]; trips: number; last: Date }>();
    for (const r of rows) {
      const key = `${r.fullName.trim().toLowerCase()}|${(r.passportNo ?? r.email).trim().toLowerCase()}`;
      const hit = byKey.get(key);
      if (!hit) byKey.set(key, { latest: r, trips: 1, last: r.booking.startDate });
      else { hit.trips += 1; if (r.booking.startDate > hit.last) hit.last = r.booking.startDate; }
    }
    const soon = Date.now() + 183 * 86_400_000;
    const all = [...byKey.values()]
      .map(({ latest: t, trips, last }) => ({
        id: t.id, fullName: t.fullName, email: t.email, mobileNumber: t.mobileNumber, nationality: t.nationality, idType: t.idType,
        idMasked: maskId(t.passportNo), passportExpiry: t.passportExpiry, passportExpiringSoon: !!t.passportExpiry && t.passportExpiry.getTime() < soon,
        trips, lastTrip: { title: t.booking.package?.title ?? null, startDate: last },
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    const items = all.slice(pagination.skip, pagination.skip + pagination.take);
    return PaginationDto.create({ items, page: pagination.page, perPage: pagination.perPage, total: all.length });
  }

  /** Full details of one saved pilgrim, to pre-fill a new booking. Another agency's id is indistinguishable from a missing one. */
  async getClient(partnerId: string, travellerId: string, owner?: string) {
    const t = await this.repository.findClient(partnerId, travellerId, owner);
    if (!t) throw new ApiError(404, 'Client not found');
    return {
      fullName: t.fullName, gender: t.gender, email: t.email, dateOfBirth: t.dateOfBirth, nationality: t.nationality, countryCode: t.countryCode, mobileNumber: t.mobileNumber,
      passportNo: t.passportNo, passportExpiry: t.passportExpiry, idType: t.idType, emergencyContact: t.emergencyContact, dietary: t.dietary,
    };
  }
}
