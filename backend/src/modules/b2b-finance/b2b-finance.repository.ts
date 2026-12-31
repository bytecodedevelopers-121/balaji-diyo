import { Prisma, PrismaClient } from '@prisma/client';
import { InventoryTx } from '../b2b-inventory/b2b-inventory.repository';
import { Dec } from '../b2b-common/b2b-money';
import type { LockedPartner } from './settlement-currency';
import { enqueueEmail } from '../email-template/email-outbox.repository';
import { enqueueStaffAlert } from '../whatsapp/whatsapp-outbox.repository';

interface RawPartnerRow {
  id: string;
  status: LockedPartner['status'];
  currency: string;
}

export const bookingInclude = {
  package: { select: { id: true, title: true } },
  travellers: { orderBy: [{ isLead: 'desc' as const }, { createdAt: 'asc' as const }] },
  invoice: true,
  amendments: { orderBy: { createdAt: 'desc' as const } },
} as const satisfies Prisma.BookingInclude;

/** Booking statuses that still owe their unpaid balance (a trip can finish before it is paid for). */
export const DUE_STATUSES = ['CONFIRMED', 'AMENDMENT_REQUESTED', 'COMPLETED'] as const;

export const dueBookingsWhere = (partnerId: string | { in: string[] }): Prisma.BookingWhereInput => ({
  b2bPartnerId: partnerId, channel: 'B2B', b2bStatus: { in: [...DUE_STATUSES] }, paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] },
});

export const customBookingInclude = {
  package: { select: { id: true, title: true } },
  travellers: true,
  b2bPartner: { select: { id: true, partnerCode: true, legalName: true, currency: true } },
} as const satisfies Prisma.CustomBookingInclude;

/**
 * Everything a financial/booking transaction touches, on one transaction client.
 *
 * LOCK ORDER (all writers): departure(s) by id → their allotments → partner row → booking row.
 */
export class FinanceTx extends InventoryTx {
  // ── partner ────────────────────────────────────────────────────
  async lockPartner(partnerId: string): Promise<LockedPartner | null> {
    const rows = await this.tx.$queryRaw<RawPartnerRow[]>`
      SELECT id, status, currency
      FROM b2b_partners WHERE id = ${partnerId} AND "deletedAt" IS NULL FOR UPDATE`;
    const r = rows[0];
    if (!r) return null;
    return r;
  }

  /** Locks a payment proof row (take it BEFORE the partner row: proof → partner). */
  async lockProof(id: string) {
    const rows = await this.tx.$queryRaw<{ id: string; partnerId: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; bookingId: string; amount: Prisma.Decimal | string; currency: string; method: string; referenceNo: string }[]>`
      SELECT id, "partnerId", "bookingId", status, amount, currency, method::text AS method, "referenceNo" FROM b2b_payment_proofs WHERE id = ${id} FOR UPDATE`;
    const r = rows[0];
    return r ? { ...r, amount: new Dec(r.amount.toString()) } : null;
  }

  decideProof(id: string, data: Prisma.B2BPaymentProofUncheckedUpdateInput) {
    return this.tx.b2BPaymentProof.update({ where: { id }, data, select: { id: true } });
  }

  // ── booking payments ────────────────────────────────────────────────────
  async nextReceiptNo(): Promise<string> {
    const rows = await this.tx.$queryRaw<{ n: bigint }[]>`SELECT nextval('b2b_receipt_seq') AS n`;
    return `RCT-${rows[0]?.n.toString()}`;
  }

  insertBookingPayment(data: Prisma.B2BBookingPaymentUncheckedCreateInput) {
    return this.tx.b2BBookingPayment.create({ data });
  }

  /** Storage keys of every pilgrim document on a booking (to delete the files when travellers are replaced). */
  async findTravellerDocKeys(bookingId: string): Promise<string[]> {
    return (await this.tx.b2BTravellerDocument.findMany({ where: { bookingId }, select: { fileUrl: true } })).map((d) => d.fileUrl);
  }

  /** Owner and type of every document on a booking or custom request. */
  async findTravellerDocTypes(bookingId: string) {
    const docs = await this.tx.b2BTravellerDocument.findMany({ where: { bookingId }, select: { travellerId: true, customTravellerId: true, docType: true } });
    return docs.map((d) => ({ travellerId: d.travellerId ?? d.customTravellerId, docType: d.docType }));
  }

  findPendingProofCount(bookingId: string) {
    return this.tx.b2BPaymentProof.count({ where: { bookingId, status: 'PENDING' } });
  }

  // ── pricing context ─────────────────────────────────────────────────────
  async findPricingInputs(partnerId: string, packageId: string) {
    const [pkg, priceGroups, agentPrice] = await Promise.all([
      this.tx.package.findFirst({ where: { id: packageId, isActive: true, deletedAt: null }, select: { id: true, title: true, price: true, discount: true, b2bNetPrice: true, duration: true, durationType: true } }),
      this.tx.priceGroup.findMany({ where: { packageId }, select: { minPeople: true, maxPeople: true, unitPrice: true, offerUnitPrice: true, isDefault: true } }),
      // The agency's own USD price (converted to its settlement currency by the pricing engine).
      this.tx.b2BPartnerPackagePrice.findUnique({ where: { partnerId_packageId: { partnerId, packageId } }, select: { priceUsd: true } }),
    ]);
    return { pkg, priceGroups, agentUnitPriceUsd: agentPrice?.priceUsd ?? null };
  }

  async findBookingCurrency(bookingId: string): Promise<string | null> {
    const b = await this.tx.booking.findUnique({ where: { id: bookingId }, select: { currency: true } });
    return b?.currency ?? null;
  }

  findDepartureFull(id: string) {
    return this.tx.departure.findUnique({ where: { id }, select: { id: true, packageId: true, departureCost: true } });
  }

  // ── seats ───────────────────────────────────────────────────────────
  /** Records the seats a booking now occupies (seatsTaken 0 = it holds none). */
  setBookingSeats(bookingId: string, seatsTaken: number, seatAllotmentId: string | null) {
    return this.tx.booking.update({ where: { id: bookingId }, data: { seatsTaken, seatAllotmentId }, select: { id: true } });
  }

  findBookingSeats(bookingId: string) {
    return this.tx.booking.findUnique({ where: { id: bookingId }, select: { departureId: true, seatsTaken: true, seatAllotmentId: true } });
  }

  // ── bookings ────────────────────────────────────────────────────────────
  async lockBooking(id: string): Promise<void> {
    await this.tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`;
  }

  createBooking(data: Prisma.BookingUncheckedCreateInput) {
    return this.tx.booking.create({ data, include: bookingInclude });
  }

  findBooking(id: string) {
    return this.tx.booking.findUnique({ where: { id }, include: bookingInclude });
  }

  updateBooking(id: string, data: Prisma.BookingUncheckedUpdateInput) {
    return this.tx.booking.update({ where: { id }, data, include: bookingInclude });
  }

  async replaceTravellers(bookingId: string, travellers: Omit<Prisma.TravellerCreateManyInput, 'bookingId'>[]): Promise<void> {
    await this.tx.traveller.deleteMany({ where: { bookingId } });
    await this.tx.traveller.createMany({ data: travellers.map((t) => ({ ...t, bookingId })) });
  }

  upsertInvoice(bookingId: string, data: { invoiceAmount: Prisma.Decimal; invoicePayType: string; invoiceStatus: number; invoiceNote: string | null; transactionCode: string }) {
    return this.tx.invoice.upsert({ where: { bookingId }, create: { bookingId, ...data }, update: data });
  }

  // ── custom bookings ─────────────────────────────────────────────────────
  createCustomBooking(data: Prisma.CustomBookingUncheckedCreateInput) {
    return this.tx.customBooking.create({ data, include: customBookingInclude });
  }

  findCustomBooking(id: string) {
    return this.tx.customBooking.findUnique({ where: { id }, include: customBookingInclude });
  }

  updateCustomBooking(id: string, data: Prisma.CustomBookingUncheckedUpdateInput) {
    return this.tx.customBooking.update({ where: { id }, data, include: customBookingInclude });
  }

  async lockCustomBooking(id: string): Promise<void> {
    await this.tx.$queryRaw`SELECT id FROM custom_bookings WHERE id = ${id} FOR UPDATE`;
  }

  // ── amendments ──────────────────────────────────────────────────────────
  createAmendment(data: Prisma.B2BBookingAmendmentUncheckedCreateInput) {
    return this.tx.b2BBookingAmendment.create({ data });
  }

  findPendingAmendment(bookingId: string) {
    return this.tx.b2BBookingAmendment.findFirst({ where: { bookingId, status: 'PENDING' }, orderBy: { createdAt: 'desc' } });
  }

  resolveAmendment(id: string, data: Prisma.B2BBookingAmendmentUncheckedUpdateInput) {
    return this.tx.b2BBookingAmendment.update({ where: { id }, data });
  }

  // ── staff alerts ────────────────────────────────────────────────────────
  queueEmail(input: Parameters<typeof enqueueEmail>[1]) {
    return enqueueEmail(this.tx, input);
  }

  queueWhatsAppAlert(alert: Parameters<typeof enqueueStaffAlert>[1]) {
    return enqueueStaffAlert(this.tx, alert);
  }

  /** Names for the "booking submitted" alerts. */
  async findSubmitter(partnerId: string, userId: string): Promise<{ agencyName: string; submittedBy: string }> {
    const [agency, user] = await Promise.all([
      this.tx.b2BPartner.findUnique({ where: { id: partnerId }, select: { legalName: true } }),
      this.tx.user.findUnique({ where: { id: userId }, select: { firstName: true, lastName: true, email: true } }),
    ]);
    const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ');
    return { agencyName: agency?.legalName ?? '—', submittedBy: name || user?.email || '—' };
  }

  /** Active, non-deleted users who should hear about finance events for this partner. */
  async findFinanceRecipients(partnerId: string): Promise<string[]> {
    const users = await this.tx.user.findMany({
      where: { b2bPartnerId: partnerId, isActive: true, deletedAt: null, b2bRole: { in: ['AGENCY_ADMIN', 'FINANCE_MANAGER'] } },
      select: { email: true },
    });
    return users.map((u) => u.email);
  }
}

export class B2BFinanceRepository {
  constructor(private prisma: PrismaClient) {}

  withTransaction<T>(fn: (tx: FinanceTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((client) => fn(new FinanceTx(client)));
  }

  writeAudit(entry: Prisma.ActivityLogUncheckedCreateInput) {
    return this.prisma.activityLog.create({ data: entry, select: { id: true } });
  }

  // ── reads ───────────────────────────────────────────────────────────────
  findPartnerFinance(partnerId: string) {
    return this.prisma.b2BPartner.findFirst({
      where: { id: partnerId, deletedAt: null },
      select: { id: true, status: true, currency: true },
    });
  }

  /** The agency's unpaid bookings per currency (see splitDues); `startedBefore` keeps only trips that began before that date. */
  groupPartnerDues(partnerId: string, startedBefore?: Date) {
    return this.prisma.booking.groupBy({
      by: ['currency'],
      where: { ...dueBookingsWhere(partnerId), ...(startedBefore ? { startDate: { lt: startedBefore } } : {}) },
      _sum: { netPayable: true, amountPaid: true },
      _count: { _all: true },
    });
  }

  findPartnerContact(partnerId: string) {
    return this.prisma.b2BPartner.findFirst({ where: { id: partnerId, deletedAt: null }, select: { id: true, legalName: true, currency: true, status: true } });
  }

  async listPartnerBookings(partnerId: string, where: Prisma.BookingWhereInput, skip: number, take: number) {
    const filter: Prisma.BookingWhereInput = { b2bPartnerId: partnerId, channel: 'B2B', ...where };
    const [items, total] = await Promise.all([
      this.prisma.booking.findMany({ where: filter, include: bookingInclude, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.booking.count({ where: filter }),
    ]);
    return { items, total };
  }

  async listPartnerCustomBookings(partnerId: string, where: Prisma.CustomBookingWhereInput, skip: number, take: number) {
    const filter: Prisma.CustomBookingWhereInput = { b2bPartnerId: partnerId, channel: 'B2B', ...where };
    const [items, total] = await Promise.all([
      this.prisma.customBooking.findMany({ where: filter, include: customBookingInclude, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.customBooking.count({ where: filter }),
    ]);
    return { items, total };
  }

  findBooking(id: string) {
    return this.prisma.booking.findUnique({ where: { id }, include: { ...bookingInclude, b2bPartner: { select: { id: true, partnerCode: true, legalName: true } } } });
  }

  findCustomBooking(id: string) {
    return this.prisma.customBooking.findUnique({ where: { id }, include: customBookingInclude });
  }

  /** Newest first, or by travel date when the reader is chasing what is owed. */
  async listAdminBookings(where: Prisma.BookingWhereInput, skip: number, take: number, byTravelDate = false) {
    const filter: Prisma.BookingWhereInput = { channel: 'B2B', ...where };
    const [items, total] = await Promise.all([
      this.prisma.booking.findMany({ where: filter, include: { ...bookingInclude, b2bPartner: { select: { id: true, partnerCode: true, legalName: true } } }, orderBy: byTravelDate ? [{ startDate: 'asc' }, { createdAt: 'asc' }] : { createdAt: 'desc' }, skip, take }),
      this.prisma.booking.count({ where: filter }),
    ]);
    return { items, total };
  }

  async listAdminCustomBookings(where: Prisma.CustomBookingWhereInput, skip: number, take: number) {
    const filter: Prisma.CustomBookingWhereInput = { channel: 'B2B', ...where };
    const [items, total] = await Promise.all([
      this.prisma.customBooking.findMany({ where: filter, include: customBookingInclude, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.customBooking.count({ where: filter }),
    ]);
    return { items, total };
  }

  /** Documents of a booking or a custom request; `travellerId` is the owner whichever kind it is. */
  async findTravellerDocsRead(bookingId: string) {
    const docs = await this.prisma.b2BTravellerDocument.findMany({ where: { bookingId }, orderBy: { createdAt: 'asc' }, select: { id: true, travellerId: true, customTravellerId: true, docType: true, name: true, fileName: true, createdAt: true } });
    return docs.map(({ customTravellerId, ...d }) => ({ ...d, travellerId: d.travellerId ?? customTravellerId }));
  }

  findBookingPaymentsRead(bookingId: string) {
    return this.prisma.b2BBookingPayment.findMany({ where: { bookingId }, orderBy: { createdAt: 'asc' } });
  }

  /** Receipts the agent submitted against this booking (without the storage key). */
  findProofsForBookingRead(bookingId: string) {
    return this.prisma.b2BPaymentProof.findMany({
      where: { bookingId }, orderBy: { createdAt: 'desc' },
      select: { id: true, method: true, referenceNo: true, amount: true, currency: true, status: true, receivedAmount: true, reviewNote: true, createdAt: true, fileName: true },
    });
  }

  findDeparted(now: Date, take: number) {
    return this.prisma.booking.findMany({
      where: { channel: 'B2B', b2bStatus: 'CONFIRMED', endDate: { lt: now } },
      select: { id: true, b2bPartnerId: true }, take,
    });
  }

  findPartnerNotifyEmails(partnerId: string): Promise<string[]> {
    return this.prisma.user
      .findMany({ where: { b2bPartnerId: partnerId, isActive: true, deletedAt: null, b2bRole: { in: ['AGENCY_ADMIN', 'FINANCE_MANAGER'] } }, select: { email: true } })
      .then((u) => u.map((x) => x.email));
  }
}
