import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { buildAuditEntry } from '../b2b-common/b2b-audit';
import { BASE_CATALOG_CURRENCY, Dec, round2 } from '../b2b-common/b2b-money';
import { B2BFinanceRepository, FinanceTx } from '../b2b-finance/b2b-finance.repository';
import { splitDues } from '../b2b-finance/dues';
import type { LockedPartner, PostEntryInput, PostResult } from './ledger.types';
import type { LedgerAdjustmentDtoType, LedgerQueryDtoType } from './dto';
import type { Prisma } from '@prisma/client';

/** Each entry type may only move the wallet in the direction it is named for. */
const assertShape = (i: PostEntryInput): void => {
  const ok =
    (i.entryType === 'WALLET_TOPUP' && i.direction === 'CREDIT') ||
    (i.entryType === 'BOOKING_DEBIT' && i.direction === 'DEBIT') ||
    (i.entryType === 'COMMISSION_CREDIT' && i.direction === 'CREDIT') ||
    (i.entryType === 'REFUND_CREDIT' && i.direction === 'CREDIT') ||
    i.entryType === 'ADJUSTMENT';
  if (!ok) throw ApiError.internal(`Invalid ledger entry shape: ${i.entryType}/${i.direction}`);
};

/**
 * Each agency settles in ONE currency (its wallet and ledger). Money in any other currency is refused:
 * there is no FX conversion. `currency` null = a legacy row from before currencies were recorded (USD only).
 */
export const assertSettlesIn = (partner: { currency: string }, currency: string | null | undefined, what: string): void => {
  const c = currency ?? BASE_CATALOG_CURRENCY;
  if (c !== partner.currency) {
    throw new ApiError(409, `${what} is in ${c}, but this agency settles in ${partner.currency}. Contact us to sort out the currency.`);
  }
};

/** Card top-ups go through the payment gateway, which credits USD; other agencies top up by bank transfer. */
export const assertCardTopUpCurrency = (partner: { currency: string }): void => {
  if (partner.currency !== BASE_CATALOG_CURRENCY) {
    throw new ApiError(409, `Card top-ups are available for ${BASE_CATALOG_CURRENCY} accounts only. Your agency settles in ${partner.currency}: top up by bank transfer instead.`);
  }
};

/** Spends wallet money on the agency's unpaid bookings, inside the caller's transaction. Returns the new partner state. */
export type DuesSettler = (tx: FinanceTx, partner: LockedPartner, actorId: string) => Promise<LockedPartner>;

export class B2BLedgerService {
  private duesSettler: DuesSettler | null = null;

  constructor(private repository: B2BFinanceRepository) {}

  /** Set by the booking service, which owns booking payments (it depends on this service, so it cannot be injected here). */
  setDuesSettler(settler: DuesSettler): void {
    this.duesSettler = settler;
  }

  /** After money comes into the wallet: pay off whatever the agency still owes on its bookings. */
  settleDues(tx: FinanceTx, partner: LockedPartner, actorId: string): Promise<LockedPartner> {
    return this.duesSettler ? this.duesSettler(tx, partner, actorId) : Promise.resolve(partner);
  }

  /**
   * The single way money moves. MUST be called inside a FinanceTx with `partner` freshly read by
   * `tx.lockPartner` (so the row is locked). Validates, applies the exact new balances, appends an
   * immutable entry. Returns the new partner state to chain further postings.
   */
  async post(tx: FinanceTx, partner: LockedPartner, input: PostEntryInput): Promise<PostResult> {
    assertShape(input);
    const amount = round2(input.amount);
    if (!amount.equals(input.amount) || amount.lte(0)) throw ApiError.badRequest('Amount must be positive with at most 2 decimals');

    // Idempotent replay (the partner lock makes check-then-insert safe; the unique index is the backstop).
    // Every entry type is keyed on (type, reference) — mirrors the partial unique index in the migration.
    if (input.referenceId && input.referenceType) {
      const existing = await tx.findLedgerEntry(input.entryType, input.referenceType, input.referenceId);
      if (existing) return { partner, entryId: existing.id, replayed: true };
    }

    let wallet = partner.walletBalance;
    if (input.direction === 'DEBIT') {
      if (wallet.lt(amount)) throw new ApiError(402, 'Insufficient wallet balance');
      wallet = wallet.minus(amount);
    } else {
      wallet = wallet.plus(amount);
    }

    const entry = await tx.insertLedgerEntry({
      partnerId: partner.id,
      direction: input.direction,
      entryType: input.entryType,
      amount,
      currency: partner.currency,
      balanceAfter: wallet,
      referenceType: input.referenceType ?? null,
      referenceId: input.referenceId ?? null,
      description: input.description ?? null,
      createdById: input.createdById ?? null,
    });
    await tx.applyBalances(partner.id, { walletBalance: wallet });

    return { partner: { ...partner, walletBalance: wallet }, entryId: entry.id, replayed: false };
  }

  // ── Wallet top-up settlement (called when a top-up Payment succeeds) ─────

  /**
   * Credits the wallet for a successful top-up payment — exactly once. Safe to call any number of
   * times, concurrently, from webhooks or manual status changes: the payment is re-read from the DB
   * under the partner lock and the posting is keyed on the payment id.
   */
  async creditWalletForPayment(paymentId: string): Promise<{ credited: boolean }> {
    const outcome = await this.repository.withTransaction(async (tx) => {
      const probe = await tx.findPayment(paymentId);
      if (!probe?.b2bPartnerId || probe.bookingId) return { credited: false };

      const partner = await tx.lockPartner(probe.b2bPartnerId);
      if (!partner) return { credited: false };
      const payment = await tx.findPayment(paymentId); // fresh, under the lock
      if (!payment || payment.status !== 'SUCCESS' || payment.deletedAt) return { credited: false };

      assertCardTopUpCurrency(partner);
      const res = await this.post(tx, partner, {
        direction: 'CREDIT', entryType: 'WALLET_TOPUP', amount: new Dec(payment.totalAmount.toString()),
        referenceType: 'PAYMENT', referenceId: payment.id, description: 'Wallet top-up',
      });
      if (!res.replayed) {
        await this.settleDues(tx, res.partner, 'payment-webhook');
        await tx.audit(buildAuditEntry({
          actorType: 'system', actorId: 'payment-webhook', action: 'wallet.topup_credited', title: 'Wallet topped up',
          category: 'b2b_partner', categoryId: partner.id, data: { paymentId: payment.id, amount: payment.totalAmount.toString(), ledgerEntryId: res.entryId },
        }));
      }
      return { credited: !res.replayed };
    });
    return { credited: outcome.credited };
  }

  // ── Admin: manual adjustments ─────────────────────────────────────────

  async adminAdjust(adminId: string, partnerId: string, dto: LedgerAdjustmentDtoType) {
    const entryId = await this.repository.withTransaction(async (tx) => {
      const partner = await tx.lockPartner(partnerId);
      if (!partner) throw new ApiError(404, 'Partner not found');
      const res = await this.post(tx, partner, { direction: dto.direction, entryType: 'ADJUSTMENT', amount: dto.amount, description: dto.description, createdById: adminId });
      if (dto.direction === 'CREDIT') await this.settleDues(tx, res.partner, adminId);
      await tx.audit(buildAuditEntry({
        actorType: 'admin', actorId: adminId, action: 'ledger.adjustment', title: 'Manual ledger adjustment',
        category: 'b2b_partner', categoryId: partner.id,
        data: { kind: 'ADJUSTMENT', ledgerEntryId: res.entryId, amount: dto.amount.toString(), direction: dto.direction },
      }));
      return res.entryId;
    });
    return this.summary(partnerId, entryId);
  }

  // ── Reads ─────────────────────────────────────────────────────────────────

  async summary(partnerId: string, lastEntryId: string | null = null) {
    const p = await this.repository.findPartnerFinance(partnerId);
    if (!p) throw new ApiError(404, 'Partner not found');
    const dues = splitDues(await this.repository.groupPartnerDues(partnerId), p.currency);
    return { lastEntryId, currency: p.currency, walletBalance: p.walletBalance, amountDue: dues.amount, dueBookings: dues.count, otherDues: dues.other };
  }

  async listLedger(partnerId: string, dto: LedgerQueryDtoType) {
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    const where: Prisma.B2BLedgerEntryWhereInput = {
      ...(dto.entryType ? { entryType: dto.entryType } : {}),
      ...(dto.from || dto.to ? { createdAt: { ...(dto.from ? { gte: dto.from } : {}), ...(dto.to ? { lte: dto.to } : {}) } } : {}),
    };
    const { items, total } = await this.repository.listLedger(partnerId, where, pagination.skip, pagination.take);
    const bookings = await this.repository.findLedgerBookings(items);
    const withBooking = items.map((e) => ({ ...e, booking: (e.referenceType && e.referenceId ? bookings.get(`${e.referenceType}:${e.referenceId}`) : undefined) ?? null }));
    return PaginationDto.create({ items: withBooking, page: pagination.page, perPage: pagination.perPage, total });
  }
}
