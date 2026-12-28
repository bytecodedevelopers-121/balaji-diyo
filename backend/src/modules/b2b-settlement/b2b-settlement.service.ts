import { B2BBookingStatus } from '@prisma/client';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { csvCell } from '../b2b-common/b2b-csv';
import { Dec, ZERO } from '../b2b-common/b2b-money';
import { B2BFinanceRepository } from '../b2b-finance/b2b-finance.repository';
import { splitDues } from '../b2b-finance/dues';
import { B2BSettlementRepository } from './b2b-settlement.repository';
import type { Period } from './dto';

const EXPORT_LIMIT = 10_000;
const STATUSES: B2BBookingStatus[] = ['PENDING_APPROVAL', 'CHANGES_REQUESTED', 'CONFIRMED', 'AMENDMENT_REQUESTED', 'COMPLETED', 'CANCELLED'];
const ACTIVE: B2BBookingStatus[] = ['CONFIRMED', 'AMENDMENT_REQUESTED', 'COMPLETED'];

/** What agencies owe and what they have paid. */
export class B2BSettlementService {
  constructor(
    private repository: B2BSettlementRepository,
    private finance: B2BFinanceRepository,
  ) {}

  /** What the agency still owes on its bookings right now. */
  async dues(partnerId: string) {
    const partner = await this.partner(partnerId);
    const due = splitDues(await this.finance.groupPartnerDues(partnerId), partner.currency);
    return { currency: partner.currency, amountDue: due.amount, dueBookings: due.count, otherDues: due.other };
  }

  /** One agency's bookings made and payments received in a period, and what it owes now. */
  async summary(partnerId: string, period: Period) {
    const partner = await this.partner(partnerId);
    const { from, to } = period;
    const [groups, payments, due] = await Promise.all([
      this.repository.groupBookings(partnerId, from, to), this.repository.groupPayments([partnerId], from, to), this.finance.groupPartnerDues(partnerId),
    ]);
    const byStatus = STATUSES.map((status) => {
      const g = groups.find((x) => x.b2bStatus === status);
      return { status, count: g?._count._all ?? 0, netPayable: g?._sum.netPayable ?? ZERO };
    });
    return {
      period: { from, to },
      currency: partner.currency,
      bookings: {
        byStatus: Object.fromEntries(byStatus.map(({ status, ...row }) => [status, row])),
        totals: {
          count: byStatus.reduce((n, b) => n + b.count, 0),
          netPayable: byStatus.filter((b) => ACTIVE.includes(b.status)).reduce((a, b) => a.plus(b.netPayable), ZERO),
        },
      },
      // One row per currency: amounts in different currencies are never added.
      payments: payments.map((p) => ({ currency: p.currency, count: p._count._all, amount: p._sum.amount ?? ZERO })),
      due: splitDues(due, partner.currency),
    };
  }

  /** CSV of every verified payment in the period, oldest first. */
  async exportCsv(partnerId: string, period: Period): Promise<{ csv: string; truncated: boolean }> {
    await this.partner(partnerId);
    const rows = await this.repository.paymentRows(partnerId, period.from, period.to, EXPORT_LIMIT + 1);
    const header = ['date_utc', 'receipt_no', 'booking', 'amount', 'currency', 'note'];
    const lines = rows.slice(0, EXPORT_LIMIT).map((r) =>
      [r.createdAt.toISOString(), r.receiptNo, `BA-${r.booking.bookingNumber}`, r.amount.toString(), r.currency, r.note].map(csvCell).join(','),
    );
    return { csv: [header.join(','), ...lines].join('\r\n') + '\r\n', truncated: rows.length > EXPORT_LIMIT };
  }

  // ── admin ─────────────────────────────────────────────────────────────────
  /** Every agency: payments received in the period and what it owes now, in its settlement currency. */
  async adminOverview(period: Period, page: number, perPage: number) {
    const pagination = new PaginationQueryDto({ page, perPage });
    const { partners, total } = await this.repository.listPartners(pagination.skip, pagination.take);
    const ids = partners.map((p) => p.id);
    const [payments, dues] = await Promise.all([this.repository.groupPayments(ids, period.from, period.to), this.repository.groupDues(ids)]);
    const items = partners.map((p) => {
      const received: Dec = payments.find((x) => x.partnerId === p.id && x.currency === p.currency)?._sum.amount ?? ZERO;
      const due = splitDues(dues.filter((d) => d.b2bPartnerId === p.id), p.currency);
      return { ...p, received, amountDue: due.amount, dueBookings: due.count, otherDues: due.other };
    });
    return PaginationDto.create({ items, page: pagination.page, perPage: pagination.perPage, total });
  }

  private async partner(id: string) {
    const partner = await this.finance.findPartnerFinance(id);
    if (!partner) throw new ApiError(404, 'Partner not found');
    return partner;
  }
}
