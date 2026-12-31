import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { toCsv } from '../b2b-common/b2b-csv';
import { Dec, utcDay, ZERO } from '../b2b-common/b2b-money';
import { B2BFinanceRepository } from '../b2b-finance/b2b-finance.repository';
import { splitDues } from '../b2b-finance/dues';
import { B2BSettlementRepository } from './b2b-settlement.repository';
import { buildAccounts } from './statement';
import type { Period } from './dto';

/** Blank rather than 0.00 on the side of a line that has no amount. */
const amount = (d: Dec): string => (d.isZero() ? '' : d.toFixed(2));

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

  /**
   * One agency's account statement for a period: every charge and credit with a running balance, the transfer receipts
   * sent or decided in it (whatever their outcome), and what is owed now. Reviewer names are for staff only.
   */
  async statement(partnerId: string, period: Period, viewer: 'staff' | 'partner') {
    const partner = await this.repository.findPartner(partnerId);
    if (!partner) throw new ApiError(404, 'Partner not found');
    const { from, to } = period;
    const [bookings, proofs, due] = await Promise.all([
      this.repository.statementBookings(partnerId, to), this.repository.statementReceipts(partnerId, from, to), this.finance.groupPartnerDues(partnerId),
    ]);
    const reviewers = viewer === 'staff' ? await this.reviewerNames(proofs.flatMap((p) => p.reviewedById ?? [])) : null;
    const receiptNos = new Map(bookings.flatMap((b) => b.b2bPayments.map((p) => [p.proofId, p.receiptNo] as const)));
    return {
      partner,
      period: { from, to },
      generatedAt: new Date(),
      currency: partner.currency,
      accounts: buildAccounts(bookings, partner.currency, from, to),
      receipts: proofs.map(({ reviewedById, booking, ...p }) => ({
        ...p, bookingRef: `BA-${booking.bookingNumber}`, receiptNo: receiptNos.get(p.id) ?? null,
        ...(reviewers ? { reviewedBy: reviewedById ? reviewers.get(reviewedById) ?? null : null } : {}),
      })),
      due: splitDues(due, partner.currency),
    };
  }

  /** The statement as one CSV: account lines per currency, then the receipts. */
  async exportCsv(partnerId: string, period: Period, viewer: 'staff' | 'partner'): Promise<string> {
    const s = await this.statement(partnerId, period, viewer);
    const day = (d: Date | null) => (d ? utcDay(d) : '');
    const header = ['section', 'currency', 'date_utc', 'type', 'booking', 'reference', 'details', 'due_balance', 'amount_received', 'balance', 'receipt_status', 'amount_sent', 'amount_verified', 'decided_utc', ...(viewer === 'staff' ? ['reviewed_by'] : [])];
    const rows = [
      ...s.accounts.flatMap((a) => [
        ['ACCOUNT', a.currency, day(s.period.from), 'OPENING_BALANCE', '', '', 'Opening balance', '', '', a.opening.toFixed(2)],
        ...a.entries.map((e) => ['ACCOUNT', a.currency, day(e.date), e.type, e.bookingRef, e.receiptNo, e.details, amount(e.charge), amount(e.credit), e.balance.toFixed(2)]),
        ['ACCOUNT', a.currency, day(s.period.to), 'CLOSING_BALANCE', '', '', 'Closing balance', '', '', a.closing.toFixed(2)],
      ]),
      ...s.receipts.map((r) => [
        'RECEIPT', r.currency, day(r.createdAt), r.method, r.bookingRef, r.referenceNo, r.reviewNote, '', '', '',
        r.status, r.amount.toFixed(2), r.receivedAmount?.toFixed(2), day(r.reviewedAt), ...('reviewedBy' in r ? [r.reviewedBy] : []),
      ]),
    ];
    return toCsv(header, rows.map((r) => [...r, ...Array<string>(header.length - r.length).fill('')]));
  }

  private async reviewerNames(ids: string[]): Promise<Map<string, string>> {
    const users = await this.repository.findUserNames([...new Set(ids)]);
    return new Map(users.map((u) => [u.id, [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email]));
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
