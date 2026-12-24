import { csvCell } from '../b2b-common/b2b-csv';
import { Prisma, B2BBookingStatus } from '@prisma/client';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { buildAuditEntry } from '../b2b-common/b2b-audit';
import { Dec, ZERO, round2 } from '../b2b-common/b2b-money';
import { B2BFinanceRepository } from '../b2b-finance/b2b-finance.repository';
import { B2BLedgerService } from '../b2b-ledger/b2b-ledger.service';
import { B2BSettlementRepository } from './b2b-settlement.repository';
import type { Period, RecordSettlementDtoType } from './dto';

const EXPORT_LIMIT = 10_000;
const STATUSES: B2BBookingStatus[] = ['PENDING_APPROVAL', 'CHANGES_REQUESTED', 'CONFIRMED', 'AMENDMENT_REQUESTED', 'COMPLETED', 'CANCELLED'];
const dec = (v: Prisma.Decimal | null | undefined): Dec => (v ? new Dec(v.toString()) : ZERO);

export class B2BSettlementService {
  constructor(
    private repository: B2BSettlementRepository,
    private finance: B2BFinanceRepository,
    private ledger: B2BLedgerService,
  ) {}

  /** Reconciliation for one partner and period. All money is Decimal. */
  async summary(partnerId: string, period: Period) {
    const partner = await this.finance.findPartnerFinance(partnerId);
    if (!partner) throw new ApiError(404, 'Partner not found');
    const { from, to } = period;

    const [bookingGroups, ledgerGroups, opening, closing, cancelled] = await Promise.all([
      this.repository.groupBookings(partnerId, from, to),
      this.repository.groupLedger(partnerId, from, to),
      this.repository.lastEntry(partnerId, { before: from }),
      this.repository.lastEntry(partnerId, { atOrBefore: to }),
      this.repository.cancelledBookings(partnerId, from, to),
    ]);

    // Bookings created in the period, by status.
    const byStatus = Object.fromEntries(STATUSES.map((s) => [s, { count: 0, grossClientPrice: ZERO, netPayable: ZERO, commission: ZERO, agentMarkup: ZERO }])) as Record<string, { count: number; grossClientPrice: Dec; netPayable: Dec; commission: Dec; agentMarkup: Dec }>;
    for (const g of bookingGroups) {
      if (!g.b2bStatus || !byStatus[g.b2bStatus]) continue;
      byStatus[g.b2bStatus] = { count: g._count._all, grossClientPrice: dec(g._sum.totalPrice), netPayable: dec(g._sum.netPayable), commission: dec(g._sum.commissionAmount), agentMarkup: dec(g._sum.agentMarkup) };
    }

    // Cancelled-and-paid bookings: refunded vs retained, and the share of commission that was reversed.
    const movements = await this.repository.ledgerForBookings(cancelled.map((c) => c.id));
    let commissionReversed = ZERO;
    let commissionOfCancelledPaid = ZERO; // commission was earned when these were booked, then (partly) reversed
    let penaltiesRetained = ZERO;
    for (const c of cancelled) {
      const mine = movements.filter((m) => m.bookingId === c.id);
      const paid = mine.filter((m) => m.direction === 'DEBIT').reduce((a, m) => a.plus(dec(m.amount)), ZERO);
      const refunded = mine.filter((m) => m.direction === 'CREDIT').reduce((a, m) => a.plus(dec(m.amount)), ZERO);
      if (paid.lte(0)) continue; // never charged (e.g. rejected request): no commission was ever earned
      commissionOfCancelledPaid = commissionOfCancelledPaid.plus(dec(c.commissionAmount));
      commissionReversed = commissionReversed.plus(round2(dec(c.commissionAmount).times(Dec.min(refunded.dividedBy(paid), new Dec(1)))));
      penaltiesRetained = penaltiesRetained.plus(Dec.max(paid.minus(refunded), ZERO));
    }
    const activeStatuses = ['CONFIRMED', 'AMENDMENT_REQUESTED', 'COMPLETED'] as const;
    const commissionEarned = activeStatuses.reduce((a, s) => a.plus((byStatus[s] as { commission: Dec }).commission), ZERO).plus(commissionOfCancelledPaid);
    const markupTotal = activeStatuses.reduce((a, s) => a.plus((byStatus[s] as { agentMarkup: Dec }).agentMarkup), ZERO);

    // Ledger movements in the period.
    let walletNet = ZERO;
    const byType = ledgerGroups.map((g) => {
      const amount = dec(g._sum.amount);
      walletNet = walletNet.plus(g.direction === 'CREDIT' ? amount : amount.negated());
      return { entryType: g.entryType, direction: g.direction, count: g._count._all, amount };
    });
    const sum = (types: string[], dir?: 'DEBIT' | 'CREDIT') => byType.filter((r) => types.includes(r.entryType) && (!dir || r.direction === dir)).reduce((a, r) => a.plus(r.amount), ZERO);

    const openingWallet = dec(opening?.balanceAfter);
    const closingWallet = dec(closing?.balanceAfter);

    return {
      period: { from, to },
      currency: partner.currency,
      bookings: {
        byStatus,
        totals: {
          count: STATUSES.reduce((a, s) => a + (byStatus[s] as { count: number }).count, 0),
          grossClientPrice: activeStatuses.reduce((a, s) => a.plus((byStatus[s] as { grossClientPrice: Dec }).grossClientPrice), ZERO),
          netPayable: activeStatuses.reduce((a, s) => a.plus((byStatus[s] as { netPayable: Dec }).netPayable), ZERO),
        },
      },
      commission: { earned: commissionEarned, reversed: commissionReversed, net: commissionEarned.minus(commissionReversed) },
      agentMarkup: markupTotal,
      ledger: {
        byType,
        topUps: sum(['WALLET_TOPUP'], 'CREDIT'),
        bookingDebits: sum(['BOOKING_DEBIT'], 'DEBIT'),
        refunds: sum(['REFUND_CREDIT'], 'CREDIT'),
        commissionPayouts: sum(['COMMISSION_CREDIT'], 'CREDIT'),
        adjustmentsNet: sum(['ADJUSTMENT'], 'CREDIT').minus(sum(['ADJUSTMENT'], 'DEBIT')),
        cancellationPenaltiesRetained: penaltiesRetained,
      },
      position: {
        opening: { wallet: openingWallet },
        closing: { wallet: closingWallet },
        movement: { wallet: walletNet },
        // The statement is only trustworthy if opening + movement == closing.
        reconciles: openingWallet.plus(walletNet).equals(closingWallet),
        current: { wallet: partner.walletBalance },
      },
    };
  }

  /** CSV statement of every ledger entry in the period, oldest first, with running balances. */
  async exportCsv(partnerId: string, period: Period): Promise<{ csv: string; truncated: boolean }> {
    const partner = await this.finance.findPartnerFinance(partnerId);
    if (!partner) throw new ApiError(404, 'Partner not found');
    const rows = await this.repository.ledgerRows(partnerId, period.from, period.to, EXPORT_LIMIT + 1);
    const truncated = rows.length > EXPORT_LIMIT;
    const header = ['date_utc', 'entry_id', 'type', 'direction', 'amount', 'currency', 'wallet_balance_after', 'reference_type', 'reference_id', 'description'];
    const lines = rows.slice(0, EXPORT_LIMIT).map((r) =>
      [r.createdAt.toISOString(), r.id, r.entryType, r.direction, r.amount.toString(), r.currency, r.balanceAfter.toString(), r.referenceType, r.referenceId, r.description].map(csvCell).join(','),
    );
    return { csv: [header.join(','), ...lines].join('\r\n') + '\r\n', truncated };
  }

  // ── admin ─────────────────────────────────────────────────────────────────
  async adminOverview(period: Period, page: number, perPage: number) {
    const pagination = new PaginationQueryDto({ page, perPage });
    const { partners, total, grouped } = await this.repository.overview(period.from, period.to, pagination.skip, pagination.take);
    const items = partners.map((p) => {
      const mine = grouped.filter((g) => g.partnerId === p.id);
      const sum = (types: string[]) => mine.filter((g) => types.includes(g.entryType)).reduce((a, g) => a.plus(dec(g._sum.amount)), ZERO);
      return {
        ...p,
        period: { topUps: sum(['WALLET_TOPUP']), bookingDebits: sum(['BOOKING_DEBIT']), refunds: sum(['REFUND_CREDIT']), commissionPayouts: sum(['COMMISSION_CREDIT']) },
      };
    });
    return PaginationDto.create({ items, page: pagination.page, perPage: pagination.perPage, total });
  }

  /**
   * Records a commission payout / adjustment as one immutable ledger entry. A supplied
   * `settlementRef` is an idempotency key: re-sending the same request returns the original result, and using it for
   * anything else (another agency, amount or direction) is refused. A credit then pays off the agency's unpaid
   * bookings, like all other money coming into the wallet.
   */
  async record(adminId: string, partnerId: string, dto: RecordSettlementDtoType, period: Period) {
    const out = await this.finance.withTransaction(async (tx) => {
      const partner = await tx.lockPartner(partnerId);
      if (!partner) throw new ApiError(404, 'Partner not found');
      const base = dto.settlementRef ? { referenceType: 'SETTLEMENT' as const, referenceId: dto.settlementRef } : {};
      const direction = dto.kind === 'COMMISSION_CREDIT' ? 'CREDIT' : dto.direction;
      if (dto.settlementRef) {
        const existing = await tx.findLedgerEntry(dto.kind, 'SETTLEMENT', dto.settlementRef);
        if (existing && (existing.partnerId !== partnerId || existing.direction !== direction || !existing.amount.equals(dto.amount))) {
          throw new ApiError(409, `Reference ${dto.settlementRef} is already used for a different entry. Use another reference.`);
        }
      }
      const res = await this.ledger.post(tx, partner, { direction, entryType: dto.kind, description: dto.description, amount: dto.amount, createdById: adminId, ...base });
      if (!res.replayed) {
        if (direction === 'CREDIT') await this.ledger.settleDues(tx, res.partner, adminId);
        await tx.audit(buildAuditEntry({
          actorType: 'admin', actorId: adminId, action: 'settlement.recorded', title: `Settlement recorded: ${dto.kind}`, category: 'b2b_partner', categoryId: partnerId,
          data: { kind: dto.kind, amount: dto.amount.toString(), ledgerEntryId: res.entryId, settlementRef: dto.settlementRef ?? null },
        }));
      }
      return { replayed: res.replayed, entryId: res.entryId };
    });
    return { replayed: out.replayed, ledgerEntryId: out.entryId, summary: await this.summary(partnerId, period) };
  }
}
