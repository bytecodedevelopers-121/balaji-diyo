import { Prisma, PrismaClient, type B2BTravellerDocType } from '@prisma/client';

export class B2BTravellerRepository {
  constructor(private prisma: PrismaClient) {}

  /** The booking plus its travellers; `partnerId` null = staff (any agency). */
  findBooking(bookingId: string, partnerId: string | null, owner?: string) {
    return this.prisma.booking.findFirst({
      where: { id: bookingId, channel: 'B2B', ...(partnerId ? { b2bPartnerId: partnerId } : {}), ...(owner ? { b2bCreatedById: owner } : {}) },
      select: { id: true, b2bPartnerId: true, b2bStatus: true, startDate: true, endDate: true, package: { select: { title: true } }, travellers: { select: { id: true, isLead: true } } },
    });
  }

  findTraveller(bookingId: string, travellerId: string) {
    return this.prisma.traveller.findFirst({ where: { id: travellerId, bookingId } });
  }

  /** Updates the traveller and, for the lead, the lead copy stored on the booking row. */
  updateTraveller(bookingId: string, travellerId: string, isLead: boolean, data: Prisma.TravellerUncheckedUpdateInput) {
    return this.prisma.$transaction(async (tx) => {
      const t = await tx.traveller.update({ where: { id: travellerId }, data });
      if (isLead) {
        await tx.booking.update({
          where: { id: bookingId },
          data: { fullName: t.fullName, email: t.email, dateOfBirth: t.dateOfBirth, nationality: t.nationality, countryCode: t.countryCode, mobileNumber: t.mobileNumber },
        });
      }
      return t;
    });
  }

  listDocuments(bookingId: string) {
    return this.prisma.b2BTravellerDocument.findMany({ where: { bookingId }, orderBy: { createdAt: 'asc' }, select: { id: true, travellerId: true, docType: true, name: true, fileName: true, createdAt: true } });
  }

  countDocuments(travellerId: string) {
    return this.prisma.b2BTravellerDocument.count({ where: { travellerId } });
  }

  findDocument(docId: string, travellerId: string, bookingId: string) {
    return this.prisma.b2BTravellerDocument.findFirst({ where: { id: docId, travellerId, bookingId } });
  }

  findDocumentsOfType(travellerId: string, docType: B2BTravellerDocType) {
    return this.prisma.b2BTravellerDocument.findMany({ where: { travellerId, docType }, select: { id: true, fileUrl: true } });
  }

  createDocument(data: Prisma.B2BTravellerDocumentUncheckedCreateInput) {
    return this.prisma.b2BTravellerDocument.create({ data, select: { id: true, travellerId: true, docType: true, name: true, fileName: true, createdAt: true } });
  }

  deleteDocuments(ids: string[]) {
    return this.prisma.b2BTravellerDocument.deleteMany({ where: { id: { in: ids } } });
  }

  /** Every pilgrim this agency has booked, newest record first (deduplicated by the caller). */
  findClientRows(partnerId: string, q: string | undefined, owner?: string) {
    return this.prisma.traveller.findMany({
      where: {
        booking: { channel: 'B2B', b2bPartnerId: partnerId, ...(owner ? { b2bCreatedById: owner } : {}) },
        ...(q ? { OR: [{ fullName: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }, { passportNo: { contains: q, mode: 'insensitive' } }] } : {}),
      },
      orderBy: { createdAt: 'desc' }, take: 3000,
      include: { booking: { select: { id: true, bookingNumber: true, b2bStatus: true, startDate: true, package: { select: { title: true } } } } },
    });
  }

  /** Every row (across bookings) for one pilgrim, matched by name case-insensitively; the caller narrows by client key. */
  findRowsByName(partnerId: string, fullName: string, owner?: string) {
    return this.prisma.traveller.findMany({
      where: { fullName: { equals: fullName.trim(), mode: 'insensitive' }, booking: { channel: 'B2B', b2bPartnerId: partnerId, ...(owner ? { b2bCreatedById: owner } : {}) } },
      orderBy: { createdAt: 'desc' },
      include: { booking: { select: { id: true, bookingNumber: true, b2bStatus: true, startDate: true, package: { select: { title: true } } } } },
    });
  }

  clientStates(partnerId: string) {
    return this.prisma.b2BClientState.findMany({ where: { partnerId }, select: { clientKey: true, status: true } });
  }

  clientState(partnerId: string, clientKey: string) {
    return this.prisma.b2BClientState.findUnique({ where: { partnerId_clientKey: { partnerId, clientKey } } });
  }

  setClientState(partnerId: string, clientKey: string, status: 'ARCHIVED' | 'DELETED', userId: string) {
    return this.prisma.b2BClientState.upsert({
      where: { partnerId_clientKey: { partnerId, clientKey } },
      update: { status, changedById: userId, changedAt: new Date() },
      create: { partnerId, clientKey, status, changedById: userId },
    });
  }

  clearClientState(partnerId: string, clientKey: string) {
    return this.prisma.b2BClientState.deleteMany({ where: { partnerId, clientKey } });
  }

  findClient(partnerId: string, travellerId: string, owner?: string) {
    return this.prisma.traveller.findFirst({ where: { id: travellerId, booking: { channel: 'B2B', b2bPartnerId: partnerId, ...(owner ? { b2bCreatedById: owner } : {}) } } });
  }
}
