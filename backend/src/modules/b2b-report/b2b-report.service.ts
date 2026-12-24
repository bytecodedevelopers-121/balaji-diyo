import type { Prisma } from '@prisma/client';
import { ApiError } from '../../common/exceptions/api-error';
import { BASE_CATALOG_CURRENCY, Dec, ZERO } from '../b2b-common/b2b-money';
import { toCsv } from '../b2b-common/b2b-csv';
import { missingDocTypes, travellerIssues } from '../b2b-traveller/traveller.rules';
import { B2BFinanceRepository } from '../b2b-finance/b2b-finance.repository';
import { splitDues } from '../b2b-finance/dues';
import { B2BReportRepository } from './b2b-report.repository';
import type { BookingsExportQueryDtoType, DepartureReportQueryDtoType, ReportPeriodDtoType } from './dto';

const DAY_MS = 86_400_000;
const EXPORT_LIMIT = 20_000;
const d = (v: Prisma.Decimal | null | undefined): Dec => (v ? new Dec(v.toString()) : ZERO);
const day = (v: Date | null | undefined): string => (v ? v.toISOString().slice(0, 10) : '');

/**
 * Money from different agencies may be in different currencies (NPR, INR, USD) and is never added across them:
 * totals are one amount per currency. Rows from before currencies were recorded were USD.
 */
type MoneyTotals = { currency: string; amount: Dec }[];
class Totals {
  private m = new Map<string, Dec>();
  add(currency: string | null | undefined, amount: Dec): this {
    const c = currency ?? BASE_CATALOG_CURRENCY;
    this.m.set(c, (this.m.get(c) ?? ZERO).plus(amount));
    return this;
  }
  list(): MoneyTotals {
    return [...this.m].filter(([, a]) => !a.isZero()).map(([currency, amount]) => ({ currency, amount })).sort((a, b) => a.currency.localeCompare(b.currency));
  }
}

const pickTrip = (b: { id: string; startDate: Date; numberOfTraveller: number; package: { title: string } | null }) => ({
  id: b.id, startDate: b.startDate, travellers: b.numberOfTraveller, packageTitle: b.package?.title ?? null,
});

/** Inclusive UTC day range; defaults to the last 90 days. */
const period = (p: ReportPeriodDtoType): { from: Date; to: Date } => {
  const to = p.to ? new Date(`${p.to}T23:59:59.999Z`) : new Date();
  const from = p.from ? new Date(`${p.from}T00:00:00.000Z`) : new Date(to.getTime() - 90 * DAY_MS);
  if (from.getTime() > to.getTime()) throw new ApiError(400, '"from" must not be after "to"');
  return { from, to };
};

export class B2BReportService {
  constructor(
    private repository: B2BReportRepository,
    private finance: B2BFinanceRepository,
  ) {}

  /** The figures at the top of an agency's page. A section the viewer may not see is null, never zero. */
  async partnerSummary(partnerId: string, access: { finance: boolean; bookings: boolean }) {
    const partner = await this.finance.findPartnerFinance(partnerId);
    if (!partner) throw new ApiError(404, 'Partner not found');
    const [finance, bookings] = await Promise.all([
      access.finance ? this.partnerFinance(partner) : null,
      access.bookings ? this.partnerBookings(partnerId) : null,
    ]);
    return { currency: partner.currency, finance, bookings };
  }

  private async partnerFinance(partner: { id: string; currency: string; walletBalance: Prisma.Decimal }) {
    const today = new Date(`${day(new Date())}T00:00:00.000Z`);
    const [due, overdue, proofs] = await Promise.all([
      this.finance.groupPartnerDues(partner.id), this.finance.groupPartnerDues(partner.id, today), this.repository.partnerProofsPending(partner.id),
    ]);
    const pending = new Totals();
    for (const p of proofs) pending.add(p.currency, d(p._sum.amount));
    return {
      walletBalance: partner.walletBalance,
      due: splitDues(due, partner.currency),
      // No payment deadline is stored, so a due is overdue once its trip has started unpaid.
      overdue: splitDues(overdue, partner.currency),
      proofsPending: { count: proofs.reduce((n, p) => n + p._count._all, 0), amount: pending.list() },
    };
  }

  private async partnerBookings(partnerId: string) {
    const today = new Date(`${day(new Date())}T00:00:00.000Z`);
    const [toDecide, booking, custom] = await Promise.all([
      this.repository.partnerBookingsToDecide(partnerId), this.repository.partnerNextBooking(partnerId, today), this.repository.partnerNextCustomBooking(partnerId, today),
    ]);
    const useCustom = custom && (!booking || custom.startDate < booking.startDate);
    const next = useCustom
      ? { kind: 'CUSTOM' as const, reference: `CUSTOM-${custom.id.slice(-6).toUpperCase()}`, ...pickTrip(custom) }
      : booking ? { kind: 'BOOKING' as const, reference: `BA-${booking.bookingNumber}`, ...pickTrip(booking) } : null;
    return { awaitingApproval: toDecide.approvals, amendmentRequests: toDecide.amendments, nextDeparture: next };
  }


  async overview(query: ReportPeriodDtoType) {
    const { from, to } = period(query);
    const now = new Date();
    const [partners, bookings, collected, receivables, pending, top, departures] = await Promise.all([
      this.repository.partnersByStatus(), this.repository.bookingsByStatus(from, to), this.repository.collected(from, to), this.repository.openReceivables(),
      this.repository.pendingProofs(), this.repository.topPartners(from, to),
      this.repository.upcomingDepartures({ departureDate: { gte: now }, totalSeats: { not: null } }, 8),
    ]);

    const owedBy = new Map<string, Dec>();
    const receivable = new Totals();
    for (const r of receivables) {
      const owed = d(r.netPayable).minus(d(r.amountPaid));
      receivable.add(r.currency, owed);
      const key = `${r.b2bPartnerId}:${r.currency ?? BASE_CATALOG_CURRENCY}`;
      owedBy.set(key, (owedBy.get(key) ?? ZERO).plus(owed));
    }
    const collectedTotals = new Totals();
    for (const c of collected) collectedTotals.add(c.currency, c.direction === 'IN' ? d(c._sum.amount) : d(c._sum.amount).negated());
    const pendingTotals = new Totals();
    for (const p of pending) pendingTotals.add(p.currency, d(p._sum.amount));

    const byStatus = new Map<string, { status: string | null; count: number; travellers: number; netPayable: Totals }>();
    for (const b of bookings) {
      const key = b.b2bStatus ?? '';
      const row = byStatus.get(key) ?? { status: b.b2bStatus, count: 0, travellers: 0, netPayable: new Totals() };
      row.count += b._count._all;
      row.travellers += b._sum.numberOfTraveller ?? 0;
      row.netPayable.add(b.currency, d(b._sum.netPayable));
      byStatus.set(key, row);
    }
    const names = new Map((await this.repository.partnerNames(top.map((t) => t.b2bPartnerId).filter((x): x is string => !!x))).map((p) => [p.id, p]));

    return {
      period: { from, to },
      partners: Object.fromEntries(partners.map((p) => [p.status, p._count._all])),
      bookings: [...byStatus.values()].map((b) => ({ status: b.status, count: b.count, travellers: b.travellers, netPayable: b.netPayable.list() })),
      money: {
        collected: collectedTotals.list(),
        receivable: receivable.list(),
        awaitingVerification: { count: pending.reduce((n, p) => n + p._count._all, 0), amount: pendingTotals.list() },
      },
      // Outstanding counts only the agency's settlement currency; `money.receivable` lists every currency.
      topPartners: top.map((t) => {
        const p = t.b2bPartnerId ? names.get(t.b2bPartnerId) : undefined;
        return {
          partnerId: t.b2bPartnerId, legalName: p?.legalName ?? '—', partnerCode: p?.partnerCode ?? '', currency: p?.currency ?? BASE_CATALOG_CURRENCY,
          bookings: t._count._all, travellers: t._sum.numberOfTraveller ?? 0, netPayable: d(t._sum.netPayable), paid: d(t._sum.amountPaid), outstanding: owedBy.get(`${t.b2bPartnerId}:${p?.currency ?? BASE_CATALOG_CURRENCY}`) ?? ZERO,
        };
      }),
      departureFill: departures.map((x) => ({ id: x.id, packageTitle: x.package.title, departureDate: x.departureDate, totalSeats: x.totalSeats, booked: x.bookedSeats })),
    };
  }

  /** Upcoming departures with who is booked, how many pilgrims are travel-ready, and what is still owed. */
  async departures(query: DepartureReportQueryDtoType) {
    const now = new Date();
    const from = query.from ? new Date(`${query.from}T00:00:00.000Z`) : now;
    const where: Prisma.DepartureWhereInput = { departureDate: { gte: from, ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}) }, ...(query.packageId ? { packageId: query.packageId } : {}) };
    const deps = await this.repository.upcomingDepartures(where, 200);
    const bookings = deps.length ? await this.repository.bookingsForDepartures(deps.map((x) => x.id)) : [];
    const docs = bookings.length ? await this.repository.documentTypesByTraveller(bookings.map((b) => b.id)) : [];
    const have = new Map<string, string[]>();
    for (const x of docs) have.set(x.travellerId, [...(have.get(x.travellerId) ?? []), x.docType]);

    return deps.map((dep) => {
      const mine = bookings.filter((b) => b.departureId === dep.id);
      let pilgrims = 0, ready = 0;
      const owed = new Totals();
      for (const b of mine) {
        owed.add(b.currency, d(b.netPayable).minus(d(b.amountPaid)));
        const title = b.package?.title ?? '';
        for (const t of b.travellers) {
          pilgrims += 1;
          const missing = missingDocTypes(t, title, (have.get(t.id) ?? []) as never[]);
          const blocked = travellerIssues(t, { endDate: b.endDate, packageTitle: title }).some((i) => i.code === 'DETAILS_MISSING' || i.severity === 'blocker');
          if (missing.length === 0 && !blocked) ready += 1;
        }
      }
      return {
        id: dep.id, packageId: dep.package.id, packageTitle: dep.package.title, departureDate: dep.departureDate, totalSeats: dep.totalSeats, booked: dep.bookedSeats,
        b2bBookings: mine.length, pilgrims, pilgrimsReady: ready, outstanding: owed.list(),
      };
    });
  }

  /** Pilgrim list for visa/permit applications and hotels. Contains personal data: staff with booking access only. */
  async manifestCsv(departureId: string): Promise<{ csv: string; filename: string }> {
    const dep = await this.repository.findDeparture(departureId);
    if (!dep) throw new ApiError(404, 'Departure not found');
    const bookings = await this.repository.manifestRows(departureId);
    const header = ['No', 'Booking', 'Agency', 'Name', 'Lead', 'Gender', 'Date of birth', 'Nationality', 'ID type', 'Passport / ID no', 'Passport expiry', 'Mobile', 'Email', 'Emergency contact', 'Dietary', 'Booking status', 'Payment status'];
    const rows: (string | number | null)[][] = [];
    let n = 0;
    for (const b of bookings) {
      for (const t of b.travellers) {
        n += 1;
        rows.push([n, `BA-${b.bookingNumber}`, b.b2bPartner?.legalName ?? '', t.fullName, t.isLead ? 'Yes' : '', t.gender, day(t.dateOfBirth), t.nationality, t.idType, t.passportNo, day(t.passportExpiry), t.mobileNumber, t.email, t.emergencyContact, t.dietary, b.b2bStatus, b.paymentStatus]);
      }
    }
    return { csv: toCsv(header, rows), filename: `manifest-${day(dep.departureDate)}-${dep.id.slice(-6)}.csv` };
  }

  async bookingsCsv(q: BookingsExportQueryDtoType): Promise<{ csv: string; truncated: boolean }> {
    const { from, to } = period(q);
    const where: Prisma.BookingWhereInput = {
      channel: 'B2B', createdAt: { gte: from, lte: to },
      ...(q.partnerId ? { b2bPartnerId: q.partnerId } : {}), ...(q.packageId ? { packageId: q.packageId } : {}), ...(q.departureId ? { departureId: q.departureId } : {}),
      ...(q.status ? { b2bStatus: q.status } : {}), ...(q.paymentStatus ? { paymentStatus: q.paymentStatus } : {}),
    };
    const rows = await this.repository.bookingsForExport(where, EXPORT_LIMIT + 1);
    const truncated = rows.length > EXPORT_LIMIT;
    const header = ['Booking', 'Created', 'Agency', 'Agency code', 'Package', 'Departure', 'Travellers', 'Lead', 'Currency', 'Client price', 'Markup', 'Commission', 'Net payable', 'Paid', 'Outstanding', 'Booking status', 'Payment status'];
    const out = rows.slice(0, EXPORT_LIMIT).map((b) => [
      `BA-${b.bookingNumber}`, day(b.createdAt), b.b2bPartner?.legalName ?? '', b.b2bPartner?.partnerCode ?? '', b.package?.title ?? '', day(b.startDate), b.numberOfTraveller, b.fullName, b.currency ?? BASE_CATALOG_CURRENCY,
      d(b.totalPrice).toString(), d(b.agentMarkup).toString(), d(b.commissionAmount).toString(), d(b.netPayable).toString(), d(b.amountPaid).toString(), d(b.netPayable).minus(d(b.amountPaid)).toString(),
      b.b2bStatus, b.paymentStatus,
    ]);
    return { csv: toCsv(header, out), truncated };
  }
}
