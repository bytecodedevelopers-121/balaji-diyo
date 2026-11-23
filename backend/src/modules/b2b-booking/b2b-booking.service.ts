import { Prisma, type B2BPaymentStatus as BookingPaymentStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { buildAuditEntry, type B2BAuditAction } from '../b2b-common/b2b-audit';
import { Dec, ZERO, round2 } from '../b2b-common/b2b-money';
import { B2BFinanceRepository, FinanceTx } from '../b2b-finance/b2b-finance.repository';
import { B2BLedgerService, assertUsdSettlement } from '../b2b-ledger/b2b-ledger.service';
import { fundingFromCode, paymentOptionsCode, planFunding } from '../b2b-ledger/credit.policy';
import { sendMail } from '../../lib/mail';
import type { CreditAlertEvent, FundingMethod, FundingPlan, ImmediateFunding, LockedPartner } from '../b2b-ledger/ledger.types';
import { computeAvailability, type AllotmentSeats } from '../b2b-inventory/availability';
import type { LockedDeparture } from '../b2b-inventory/b2b-inventory.repository';
import { resolveRate } from '../b2b-pricing/pricing.engine';
import type { MarkupMode, PolicyIssue, RateResult } from '../b2b-pricing/pricing.types';
import { travellerIssues, requiredDocTypes, missingDocTypes, type TravellerIssue } from '../b2b-traveller/traveller.rules';
import { allocateRefund, daysUntil, derivePaymentStatus, isOverdue, penaltyPctFor, planPayments, summariseSettlement, type PaymentPlan, type PlanTier, type Settlement } from './booking.policy';
import {
  AdminCancelDtoType, AmendBookingDtoType, ApproveBookingDtoType, CancelBookingDtoType, InstantBookingDtoType, ListBookingsQueryDtoType,
  OnRequestBookingDtoType, PayBookingDtoType, RejectBookingDtoType, RequestChangesDtoType, ResubmitBookingDtoType, ResolveAmendmentDtoType, TravellerDto, type TravellerDtoType,
} from './dto';

export type Actor = { kind: 'partner'; partnerId: string; userId: string; ownOnly?: boolean } | { kind: 'admin'; userId: string };

type TravellerRow = Prisma.TravellerCreateWithoutBookingInput;
interface LockedDeparturePair { dep: LockedDeparture; allotments: AllotmentSeats[] }

const AmendmentPayload = z.object({
  paxCount: z.number().int().min(1).optional(),
  departureId: z.string().optional(),
  travellers: z.array(TravellerDto).optional(),
});

const DAY_MS = 86_400_000;

const bookingRef = (n: number): string => `BA-${n}`;

/** Exactly one lead traveller; defaults to the first. */
const toTravellerRows = (list: TravellerDtoType[]): TravellerRow[] => {
  const leads = list.filter((t) => t.isLead);
  if (leads.length > 1) throw ApiError.badRequest('Only one traveller can be the lead');
  const leadIdx = leads[0] ? list.indexOf(leads[0]) : 0;
  return list.map((t, i) => ({
    fullName: t.fullName, gender: t.gender ?? null, email: t.email, dateOfBirth: t.dateOfBirth ?? null, nationality: t.nationality,
    countryCode: t.countryCode, mobileNumber: t.mobileNumber ?? null, passportNo: t.passportNo ?? null, isLead: i === leadIdx,
    passportExpiry: t.passportExpiry ?? null, idType: t.idType ?? null, emergencyContact: t.emergencyContact ?? null, dietary: t.dietary ?? null,
  }));
};

const endDateFor = (start: Date, duration: Prisma.Decimal, durationType: string): Date => {
  if (!/day/i.test(durationType)) return start;
  const days = Math.max(Math.ceil(Number(duration.toString())), 1);
  return new Date(start.getTime() + (days - 1) * DAY_MS);
};

/** Booking-blocking policy reasons → HTTP errors (conflicts are 409, contract-rule violations 422). */
const failOnPolicy = (reasons: PolicyIssue[], ignore: string[] = []): void => {
  const r = reasons.find((x) => !ignore.includes(x.code));
  if (r) throw new ApiError(r.code === 'DEPARTURE_NOT_BOOKABLE' || r.code === 'CUTOFF_PASSED' ? 409 : 422, r.message);
};

/** Hard traveller rules (a passport that expires too soon can't travel); softer problems are surfaced as warnings instead. */
const assertTravellerRules = (rows: TravellerRow[], endDate: Date, packageTitle: string): void => {
  rows.forEach((t, i) => {
    const blocker = travellerIssues(
      { nationality: t.nationality, dateOfBirth: (t.dateOfBirth as Date | null | undefined) ?? null, passportNo: t.passportNo ?? null, passportExpiry: (t.passportExpiry as Date | null | undefined) ?? null, idType: t.idType ?? null },
      { endDate, packageTitle },
    ).find((x) => x.severity === 'blocker');
    if (blocker) throw new ApiError(422, `Traveller ${i + 1} (${t.fullName}): ${blocker.message}`);
  });
};

const searchWhere = (q: string): Prisma.BookingWhereInput[] => {
  const conds: Prisma.BookingWhereInput[] = [
    { fullName: { contains: q, mode: 'insensitive' } },
    { email: { contains: q, mode: 'insensitive' } },
  ];
  const m = /^(?:BA-)?(\d{1,9})$/i.exec(q);
  if (m) conds.push({ bookingNumber: Number(m[1]) });
  return conds;
};

export class B2BBookingService {
  constructor(
    private repository: B2BFinanceRepository,
    private ledger: B2BLedgerService,
    // Webhook deliveries are written to the outbox inside each transaction; this just wakes the sender after commit.
    private webhooks: { kick(): void },
    // Pilgrim document files; removed when an approved amendment replaces the traveller list.
    private travellerFiles: { removeQuietly(keys: string[]): Promise<void> },
  ) {}

  /** Event payloads carry booking facts only — no traveller PII. */
  private eventData(
    b: { id: string; bookingNumber: number; packageId: string | null; departureId: string | null; startDate: Date; numberOfTraveller: number; netPayable: Prisma.Decimal | null; commissionAmount: Prisma.Decimal | null; agentMarkup: Prisma.Decimal | null },
    status: string,
    extra: Prisma.InputJsonObject = {},
  ): Prisma.InputJsonObject {
    return {
      bookingId: b.id, reference: bookingRef(b.bookingNumber), status, packageId: b.packageId, departureId: b.departureId, startDate: b.startDate.toISOString(),
      travellers: b.numberOfTraveller, netPayable: b.netPayable?.toString() ?? null, commissionAmount: b.commissionAmount?.toString() ?? null, agentMarkup: b.agentMarkup?.toString() ?? null, ...extra,
    };
  }

  /** SLA clock starts when a request needs human review; due = now + the partner tier's response hours. */
  private async openSla(tx: FinanceTx, partnerId: string, ref: { bookingId?: string; customBookingId?: string }, subject: string, hours: number, now: Date, priority = 'NORMAL'): Promise<void> {
    const t = await tx.createSlaTicket({ partnerId, ...ref, subject, priority, dueAt: new Date(now.getTime() + hours * 3_600_000) });
    await tx.audit(buildAuditEntry({
      actorType: 'system', actorId: 'sla-monitor', action: 'sla.created', title: 'SLA ticket opened', category: 'b2b_sla', categoryId: t.id,
      data: { partnerId, ...ref, subject, dueInHours: hours },
    }));
  }

  private async closeSla(tx: FinanceTx, ref: { bookingId?: string; customBookingId?: string }, now: Date, actor: Actor): Promise<void> {
    for (const t of await tx.resolveSlaTicketsFor(ref, now)) {
      await tx.audit(buildAuditEntry({
        actorType: actor.kind === 'admin' ? 'admin' : 'user', actorId: actor.userId, action: 'sla.resolved', title: 'SLA ticket resolved', category: 'b2b_sla', categoryId: t.id,
        data: { partnerId: t.partnerId, previousStatus: t.status, ...ref },
      }));
    }
  }

  // ═════════════════════════════ shared building blocks ═════════════════════════════

  /** Locks departures in id order (then each one's allotments) — the global lock order. */
  private async lockDepartures(tx: FinanceTx, ids: (string | null | undefined)[]): Promise<Map<string, LockedDeparturePair>> {
    const map = new Map<string, LockedDeparturePair>();
    for (const id of [...new Set(ids.filter((x): x is string => !!x))].sort()) map.set(id, await this.reloadDeparture(tx, id));
    return map;
  }

  /** Re-reads a departure we already hold the lock on (e.g. after seat counters changed in this tx). */
  private async reloadDeparture(tx: FinanceTx, id: string): Promise<LockedDeparturePair> {
    const dep = await tx.lockDeparture(id);
    if (!dep) throw new ApiError(404, 'Departure not found');
    return { dep, allotments: await tx.lockAllotments(dep.id) };
  }

  private async lockActivePartner(tx: FinanceTx, partnerId: string): Promise<LockedPartner> {
    const partner = await tx.lockPartner(partnerId);
    if (!partner) throw new ApiError(404, 'Partner not found');
    if (partner.status !== 'ACTIVE') throw new ApiError(403, 'Partner account is not active');
    return partner;
  }

  private async priceFor(tx: FinanceTx, partnerId: string, dep: LockedDeparture, pax: number, markup: { amount: Dec; mode: MarkupMode } | null, now: Date) {
    const [inputs, full] = await Promise.all([tx.findPricingInputs(partnerId, dep.packageId), tx.findDepartureFull(dep.id)]);
    if (!inputs.tier || !inputs.pkg || !full) throw new ApiError(404, 'Package or departure not found');
    const rate = resolveRate({
      tier: inputs.tier, pkg: inputs.pkg, priceGroups: inputs.priceGroups, contracts: inputs.contracts,
      departure: { departureDate: dep.departureDate, departureCost: new Dec(full.departureCost.toString()), cutoffHours: dep.cutoffHours, departureStatus: dep.departureStatus },
      travelDate: dep.departureDate, paxCount: pax, agentMarkup: markup, now,
    });
    return { rate, inputs };
  }

  private bookingData(a: {
    partnerId: string; dep: LockedDeparture; pkg: { duration: Prisma.Decimal; durationType: string }; rate: RateResult; pax: number;
    travellers: TravellerRow[]; status: 'CONFIRMED' | 'PENDING_APPROVAL' | 'PENDING_PAYMENT'; method: FundingMethod; markup: Dec; pickupDetails?: string | null;
    /** Instalment plan for pay-by-transfer bookings; omitted for bookings charged in full to the wallet/credit. */
    plan?: PaymentPlan | null;
    createdById?: string | null;
  }): Prisma.BookingUncheckedCreateInput {
    const lead = a.travellers.find((t) => t.isLead) ?? a.travellers[0];
    if (!lead) throw ApiError.badRequest('At least one traveller is required');
    return {
      packageId: a.dep.packageId,
      departureId: a.dep.id,
      startDate: a.dep.departureDate,
      endDate: endDateFor(a.dep.departureDate, a.pkg.duration, a.pkg.durationType),
      numberOfTraveller: a.pax,
      fullName: lead.fullName, email: lead.email, dateOfBirth: lead.dateOfBirth as Date | null, nationality: lead.nationality,
      countryCode: lead.countryCode, mobileNumber: lead.mobileNumber ?? null, pickupDetails: a.pickupDetails ?? null,
      paymentOptions: paymentOptionsCode(a.method),
      // totalPrice = what the agent's end client pays; the partner owes `netPayable`.
      totalPrice: a.rate.clientDisplayAmount,
      payablePercentage: 100,
      channel: 'B2B', b2bPartnerId: a.partnerId, b2bStatus: a.status, b2bCreatedById: a.createdById ?? null,
      agentMarkup: a.markup, commissionAmount: a.rate.commissionAmount, netPayable: a.rate.netPayable,
      // Wallet/credit bookings are settled in the same transaction (amountPaid is set when that happens, see recordImmediatePayment).
      paymentStatus: 'UNPAID', amountPaid: 0,
      ...(a.plan ? { advanceRequired: a.plan.advanceRequired, advanceDueAt: a.plan.advanceDueAt, balanceDueAt: a.plan.balanceDueAt } : {}),
      travellers: { create: a.travellers },
    };
  }

  /** Debits the booking's cost: wallet part as BOOKING_DEBIT, credit part as CREDIT_LINE_DRAW. */
  private async settle(
    tx: FinanceTx, partner: LockedPartner, plan: FundingPlan, ref: { type: 'BOOKING' | 'CUSTOM_BOOKING' | 'AMENDMENT'; id: string }, description: string, userId: string,
  ): Promise<{ partner: LockedPartner; entryIds: string[]; alerts: CreditAlertEvent[] }> {
    let p = partner;
    const entryIds: string[] = [];
    const alerts: CreditAlertEvent[] = [];
    if (plan.wallet.gt(0)) {
      const r = await this.ledger.post(tx, p, { account: 'WALLET', direction: 'DEBIT', entryType: 'BOOKING_DEBIT', amount: plan.wallet, referenceType: ref.type, referenceId: ref.id, description, createdById: userId });
      p = r.partner; if (r.entryId) entryIds.push(r.entryId); if (r.alert) alerts.push(r.alert);
    }
    if (plan.credit.gt(0)) {
      const r = await this.ledger.post(tx, p, { account: 'CREDIT', direction: 'DEBIT', entryType: 'CREDIT_LINE_DRAW', amount: plan.credit, referenceType: ref.type, referenceId: ref.id, description, createdById: userId });
      p = r.partner; if (r.entryId) entryIds.push(r.entryId); if (r.alert) alerts.push(r.alert);
    }
    return { partner: p, entryIds, alerts };
  }

  /** Returns money to wherever it came from (see allocateRefund). */
  private async refund(
    tx: FinanceTx, partner: LockedPartner, amount: Dec, settled: Settlement, ref: { type: 'BOOKING' | 'AMENDMENT'; id: string }, description: string, userId: string,
  ): Promise<{ partner: LockedPartner; wallet: Dec; credit: Dec; alerts: CreditAlertEvent[] }> {
    const split = allocateRefund(amount, settled, partner.creditUsed);
    let p = partner;
    const alerts: CreditAlertEvent[] = [];
    if (split.wallet.gt(0)) {
      const r = await this.ledger.post(tx, p, { account: 'WALLET', direction: 'CREDIT', entryType: 'REFUND_CREDIT', amount: split.wallet, referenceType: ref.type, referenceId: ref.id, description, createdById: userId });
      p = r.partner; if (r.alert) alerts.push(r.alert);
    }
    if (split.credit.gt(0)) {
      const r = await this.ledger.post(tx, p, { account: 'CREDIT', direction: 'CREDIT', entryType: 'REFUND_CREDIT', amount: split.credit, referenceType: ref.type, referenceId: ref.id, description, createdById: userId });
      p = r.partner; if (r.alert) alerts.push(r.alert);
    }
    return { partner: p, wallet: split.wallet, credit: split.credit, alerts };
  }

  /** Gives every seat a booking occupies back to inventory (live converted holds + any pending hold). */
  private async releaseBookingSeats(tx: FinanceTx, bookingId: string, now: Date): Promise<number> {
    let released = 0;
    for (const h of await tx.findLiveBookingHolds(bookingId)) {
      await tx.adjustSeatCounters(h.departureId, h.allotmentId, 0, -h.seatsHeld);
      await tx.markHoldSeatsReturned(h.id, now);
      released += h.seatsHeld;
    }
    const pending = await tx.findActiveHoldForBooking(bookingId);
    if (pending && (await tx.transitionHold(pending.id, 'RELEASED', now))) {
      await tx.adjustSeatCounters(pending.departureId, pending.allotmentId, -pending.seatsHeld, 0);
      released += pending.seatsHeld;
    }
    return released;
  }

  // ═════════════════════════════ payments (advance / balance) ═════════════════════════════

  private tierPlan(tier: { advancePct: Prisma.Decimal; balanceDueDays: number; advanceWindowHours: number } | null): PlanTier {
    return { advancePct: new Dec((tier?.advancePct ?? 30).toString()), balanceDueDays: tier?.balanceDueDays ?? 30, advanceWindowHours: tier?.advanceWindowHours ?? 24 };
  }

  /** Appends one row to the booking's payment history (immutable; a refund is an OUT row). */
  private async recordPayment(
    tx: FinanceTx,
    a: { id?: string; bookingId: string; partnerId: string; direction: 'IN' | 'OUT'; source: 'WALLET' | 'CREDIT' | 'MANUAL'; amount: Dec; proofId?: string; ledgerEntryId?: string | null; note?: string; userId?: string },
  ) {
    return tx.insertBookingPayment({
      ...(a.id ? { id: a.id } : {}), bookingId: a.bookingId, partnerId: a.partnerId, receiptNo: await tx.nextReceiptNo(), direction: a.direction, source: a.source,
      amount: a.amount.toString(), proofId: a.proofId ?? null, ledgerEntryId: a.ledgerEntryId ?? null, note: a.note ?? null, createdById: a.userId ?? null,
    });
  }

  /** A booking charged in full to the wallet/credit: one receipt per account used, then the booking is PAID. */
  private async recordImmediatePayment(tx: FinanceTx, b: { id: string; partnerId: string; net: Dec }, plan: FundingPlan, entryIds: string[], userId: string): Promise<void> {
    let i = 0;
    if (plan.wallet.gt(0)) await this.recordPayment(tx, { bookingId: b.id, partnerId: b.partnerId, direction: 'IN', source: 'WALLET', amount: plan.wallet, ledgerEntryId: entryIds[i++] ?? null, userId });
    if (plan.credit.gt(0)) await this.recordPayment(tx, { bookingId: b.id, partnerId: b.partnerId, direction: 'IN', source: 'CREDIT', amount: plan.credit, ledgerEntryId: entryIds[i++] ?? null, userId });
    await tx.updateBooking(b.id, { amountPaid: b.net.toString(), paymentStatus: 'PAID' });
  }

  /** Money held that did not pass through the ledger (verified transfers) = held − what the ledger shows settled. */
  private withManual(settled: Settlement, held: Dec): Settlement {
    const manual = held.minus(settled.wallet).minus(settled.credit);
    return { ...settled, manual: manual.isNegative() ? ZERO : manual };
  }

  private async recordRefundRows(tx: FinanceTx, b: { bookingId: string; partnerId: string }, r: { wallet: Dec; credit: Dec }, userId: string, note: string): Promise<void> {
    if (r.wallet.gt(0)) await this.recordPayment(tx, { ...b, direction: 'OUT', source: 'WALLET', amount: r.wallet, userId, note });
    if (r.credit.gt(0)) await this.recordPayment(tx, { ...b, direction: 'OUT', source: 'CREDIT', amount: r.credit, userId, note });
  }

  /**
   * Adds verified money to a booking, re-derives its payment status, and confirms a PENDING_PAYMENT booking once the
   * advance is covered. Call inside a transaction that holds the booking lock.
   */
  private async applyIncomingPayment(tx: FinanceTx, bookingId: string, amount: Dec, via: string): Promise<{ confirmedNow: boolean; reference: string; partnerId: string }> {
    const b = await tx.findBooking(bookingId);
    if (!b || !b.b2bPartnerId || b.netPayable === null) throw new ApiError(404, 'Booking not found');
    const net = new Dec(b.netPayable.toString());
    const held = new Dec(b.amountPaid.toString()).plus(amount);
    if (held.gt(net)) throw new ApiError(409, 'This payment is more than the amount still due on the booking');
    const advance = b.advanceRequired ? new Dec(b.advanceRequired.toString()) : null;
    const confirmedNow = b.b2bStatus === 'PENDING_PAYMENT' && (advance === null || held.gte(advance));
    const updated = await tx.updateBooking(bookingId, {
      amountPaid: held.toString(), paymentStatus: derivePaymentStatus(net, held, false), ...(confirmedNow ? { b2bStatus: 'CONFIRMED' } : {}),
    });
    if (confirmedNow && b.invoice) {
      await tx.upsertInvoice(bookingId, { invoiceAmount: net, invoicePayType: b.invoice.invoicePayType, invoiceStatus: 1, transactionCode: b.invoice.transactionCode, invoiceNote: `Advance received (${via})` });
    }
    await tx.enqueueWebhookEvent(b.b2bPartnerId, 'booking.payment_received', this.eventData(updated, updated.b2bStatus ?? 'CONFIRMED', { amount: amount.toString(), paid: held.toString(), outstanding: net.minus(held).toString(), via }));
    if (confirmedNow) await tx.enqueueWebhookEvent(b.b2bPartnerId, 'booking.confirmed', this.eventData(updated, 'CONFIRMED'));
    return { confirmedNow, reference: bookingRef(b.bookingNumber), partnerId: b.b2bPartnerId };
  }

  /**
   * Applies a finance-verified transfer receipt to a booking. Runs inside the proof-approval transaction (the proof
   * row is already locked); takes the booking lock itself. No wallet movement: the money pays the booking directly.
   */
  async recordVerifiedTransfer(tx: FinanceTx, a: { bookingId: string; partnerId: string; proofId: string; amount: Dec; adminId: string }): Promise<{ reference: string; confirmedNow: boolean }> {
    await tx.lockBooking(a.bookingId);
    const b = await tx.findBooking(a.bookingId);
    if (!b || b.channel !== 'B2B' || b.b2bPartnerId !== a.partnerId) throw new ApiError(404, 'Booking not found');
    if (!['PENDING_PAYMENT', 'CONFIRMED', 'AMENDMENT_REQUESTED'].includes(b.b2bStatus ?? '')) {
      throw new ApiError(409, `This booking is ${(b.b2bStatus ?? 'closed').toLowerCase().replace(/_/g, ' ')} and no longer accepts payments. Reject the receipt, or ask the agent to resubmit it as a wallet top-up.`);
    }
    const outstanding = new Dec((b.netPayable ?? ZERO).toString()).minus(new Dec(b.amountPaid.toString()));
    if (a.amount.gt(outstanding)) throw new ApiError(409, `Only ${outstanding.toString()} is still due on this booking; approve a smaller received amount.`);
    await this.recordPayment(tx, { bookingId: a.bookingId, partnerId: a.partnerId, direction: 'IN', source: 'MANUAL', amount: a.amount, proofId: a.proofId, userId: a.adminId, note: 'Verified bank transfer' });
    const r = await this.applyIncomingPayment(tx, a.bookingId, a.amount, 'transfer');
    await this.audit(tx, { kind: 'admin', userId: a.adminId }, 'booking.payment_recorded', 'Transfer verified against booking', a.bookingId, {
      partnerId: a.partnerId, reference: r.reference, proofId: a.proofId, amount: a.amount.toString(), confirmed: r.confirmedNow,
    });
    return { reference: r.reference, confirmedNow: r.confirmedNow };
  }

  /** Agency pays (part of) a booking from its wallet and/or credit line. */
  async payFromWallet(partnerId: string, userId: string, id: string, dto: PayBookingDtoType, owner?: string) {
    const pre = await this.repository.findBooking(id);
    if (!pre || pre.channel !== 'B2B' || pre.b2bPartnerId !== partnerId) throw new ApiError(404, 'Booking not found');
    this.assertVisible(pre, owner);
    const out = await this.repository.withTransaction(async (tx) => {
      const partner = await this.lockActivePartner(tx, partnerId);
      assertUsdSettlement(partner);
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      if (!b || b.b2bPartnerId !== partnerId) throw new ApiError(404, 'Booking not found');
      if (!['PENDING_PAYMENT', 'CONFIRMED', 'AMENDMENT_REQUESTED'].includes(b.b2bStatus ?? '')) throw new ApiError(409, 'This booking does not accept payments');
      const outstanding = new Dec((b.netPayable ?? ZERO).toString()).minus(new Dec(b.amountPaid.toString()));
      if (outstanding.lte(0)) throw new ApiError(409, 'This booking is already fully paid');
      if (dto.amount.gt(outstanding)) throw new ApiError(409, `Only ${outstanding.toString()} is still due on this booking`);

      const plan = planFunding(dto.fundingMethod, partner, dto.amount);
      // Each instalment gets its own ledger reference (the payment row id), so several can be posted against one booking.
      let p = partner;
      const alerts: CreditAlertEvent[] = [];
      const description = `${bookingRef(b.bookingNumber)} payment`;
      if (plan.wallet.gt(0)) {
        const rowId = randomUUID();
        const r = await this.ledger.post(tx, p, { account: 'WALLET', direction: 'DEBIT', entryType: 'BOOKING_DEBIT', amount: plan.wallet, referenceType: 'BOOKING_PAYMENT', referenceId: rowId, description, createdById: userId });
        p = r.partner; if (r.alert) alerts.push(r.alert);
        await this.recordPayment(tx, { id: rowId, bookingId: id, partnerId, direction: 'IN', source: 'WALLET', amount: plan.wallet, ledgerEntryId: r.entryId, userId });
      }
      if (plan.credit.gt(0)) {
        const rowId = randomUUID();
        const r = await this.ledger.post(tx, p, { account: 'CREDIT', direction: 'DEBIT', entryType: 'CREDIT_LINE_DRAW', amount: plan.credit, referenceType: 'BOOKING_PAYMENT', referenceId: rowId, description, createdById: userId });
        p = r.partner; if (r.alert) alerts.push(r.alert);
        await this.recordPayment(tx, { id: rowId, bookingId: id, partnerId, direction: 'IN', source: 'CREDIT', amount: plan.credit, ledgerEntryId: r.entryId, userId });
      }
      const applied = await this.applyIncomingPayment(tx, id, dto.amount, dto.fundingMethod.toLowerCase());
      await this.audit(tx, { kind: 'partner', partnerId, userId }, 'booking.payment_recorded', 'Booking payment from wallet/credit', id, {
        partnerId, reference: applied.reference, amount: dto.amount.toString(), wallet: plan.wallet.toString(), credit: plan.credit.toString(), confirmed: applied.confirmedNow,
      });
      return { alerts };
    });
    this.webhooks.kick();
    await this.ledger.deliverCreditAlerts(out.alerts);
    return this.getPartnerBooking(partnerId, id);
  }

  private audit(tx: FinanceTx, actor: Actor | { kind: 'system'; userId: string }, action: B2BAuditAction, title: string, bookingId: string, data: Prisma.InputJsonValue) {
    return tx.audit(buildAuditEntry({
      actorType: actor.kind === 'admin' ? 'admin' : actor.kind === 'partner' ? 'user' : 'system', actorId: actor.userId,
      action, title, category: 'b2b_booking', categoryId: bookingId, data,
    }));
  }

  // ═════════════════════════════ instant booking ═════════════════════════════

  async createInstant(partnerId: string, userId: string, dto: InstantBookingDtoType) {
    // Replay protection for the hold flow: confirming an already-converted hold returns that booking.
    let departureId = dto.departureId;
    if (dto.holdId) {
      const hold = await this.repository.findHoldForPartner(partnerId, dto.holdId);
      if (!hold) throw new ApiError(404, 'Hold not found');
      if (hold.status === 'CONVERTED' && hold.convertedBookingId) {
        return { ...(await this.getPartnerBooking(partnerId, hold.convertedBookingId)), replayed: true };
      }
      departureId = hold.departureId;
    }
    if (!departureId) throw ApiError.badRequest('departureId is required');

    const out = await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      const locks = await this.lockDepartures(tx, [departureId]);
      const { dep, allotments } = locks.get(departureId) as LockedDeparturePair;
      const partner = await this.lockActivePartner(tx, partnerId);
      assertUsdSettlement(partner);

      let pax: number;
      let hold: Awaited<ReturnType<FinanceTx['findHoldById']>> = null;
      if (dto.holdId) {
        hold = await tx.findHoldById(dto.holdId);
        if (!hold || hold.partnerId !== partnerId) throw new ApiError(404, 'Hold not found');
        if (hold.status === 'CONVERTED' && hold.convertedBookingId) return { bookingId: hold.convertedBookingId, alerts: [] as CreditAlertEvent[], replay: true };
        if (hold.status !== 'ACTIVE') throw new ApiError(409, `Hold is ${hold.status.toLowerCase()}`);
        if (hold.expiresAt.getTime() <= now.getTime()) throw new ApiError(409, 'Hold has expired');
        pax = hold.seatsHeld;
      } else {
        pax = dto.paxCount as number;
      }
      if (dto.travellers.length !== pax) throw ApiError.badRequest(`Provide details for exactly ${pax} traveller(s)`);

      // Price is always computed here, never taken from the client.
      const markup = dto.agentMarkup ? { amount: dto.agentMarkup, mode: dto.agentMarkupMode } : null;
      const { rate, inputs } = await this.priceFor(tx, partnerId, dep, pax, markup, now);
      failOnPolicy(rate.reasons);
      const pkgInfo = inputs.pkg as NonNullable<typeof inputs.pkg>;
      assertTravellerRules(toTravellerRows(dto.travellers), endDateFor(dep.departureDate, pkgInfo.duration, pkgInfo.durationType), pkgInfo.title);

      let allotmentId: string | null = hold?.allotmentId ?? null;
      if (!hold) {
        const avail = computeAvailability(dep, allotments, partnerId, now);
        if (avail.available !== null && avail.available < pax) throw new ApiError(409, `Only ${avail.available} seat(s) available on this departure`);
        allotmentId = avail.allotmentId;
      }

      // Funding is validated BEFORE any write; an insufficient balance leaves seats and ledger untouched.
      // TRANSFER books the seats now and collects an advance (then the balance) by transfer receipts or the wallet.
      const transfer = dto.fundingMethod === 'TRANSFER';
      const plan = transfer ? null : planFunding(dto.fundingMethod as ImmediateFunding, partner, rate.netPayable);
      const payPlan = transfer ? planPayments(rate.netPayable, this.tierPlan(inputs.tier), dep.departureDate, now) : null;

      const booking = await tx.createBooking(this.bookingData({
        partnerId, dep, pkg: inputs.pkg as NonNullable<typeof inputs.pkg>, rate, pax, travellers: toTravellerRows(dto.travellers), status: transfer ? 'PENDING_PAYMENT' : 'CONFIRMED',
        method: dto.fundingMethod, markup: rate.agentMarkup, pickupDetails: dto.pickupDetails, plan: payPlan, createdById: userId,
      }));

      if (hold) {
        if (!(await tx.convertHold(hold.id, booking.id))) throw new ApiError(409, 'Hold is no longer active');
        await tx.adjustSeatCounters(dep.id, allotmentId, -pax, +pax);
      } else {
        await tx.createConvertedHold({ partnerId, departureId: dep.id, seatsHeld: pax, allotmentId, expiresAt: now, bookingId: booking.id });
        await tx.adjustSeatCounters(dep.id, allotmentId, 0, +pax);
      }

      if (plan) {
        const funding = plan;
        const s = await this.settle(tx, partner, funding, { type: 'BOOKING', id: booking.id }, `${bookingRef(booking.bookingNumber)} booking`, userId);
        await this.recordImmediatePayment(tx, { id: booking.id, partnerId, net: rate.netPayable }, funding, s.entryIds, userId);
        await tx.upsertInvoice(booking.id, {
          invoiceAmount: rate.netPayable, invoicePayType: paymentOptionsCode(dto.fundingMethod), invoiceStatus: 1,
          invoiceNote: `Settled from wallet ${funding.wallet.toString()} / credit ${funding.credit.toString()}`, transactionCode: `B2B-${s.entryIds[0] ?? booking.id}`,
        });
        await this.audit(tx, { kind: 'partner', partnerId, userId }, 'booking.instant_confirmed', 'B2B booking confirmed', booking.id, {
          partnerId, reference: bookingRef(booking.bookingNumber), departureId: dep.id, pax, netPayable: rate.netPayable.toString(),
          wallet: funding.wallet.toString(), credit: funding.credit.toString(), holdId: hold?.id ?? null, ledgerEntryIds: s.entryIds,
        });
        await tx.enqueueWebhookEvent(partnerId, 'booking.confirmed', this.eventData(booking, 'CONFIRMED'));
        return { bookingId: booking.id, alerts: s.alerts, replay: false };
      }
      if (!payPlan) throw ApiError.internal('Missing payment plan');
      await tx.upsertInvoice(booking.id, {
        invoiceAmount: rate.netPayable, invoicePayType: paymentOptionsCode('TRANSFER'), invoiceStatus: 0,
        invoiceNote: `Awaiting advance of ${payPlan.advanceRequired.toString()} by ${payPlan.advanceDueAt.toISOString()}`, transactionCode: `B2B-${booking.id}`,
      });
      await this.audit(tx, { kind: 'partner', partnerId, userId }, 'booking.pending_payment', 'B2B booking awaiting advance', booking.id, {
        partnerId, reference: bookingRef(booking.bookingNumber), departureId: dep.id, pax, netPayable: rate.netPayable.toString(),
        advanceRequired: payPlan.advanceRequired.toString(), advanceDueAt: payPlan.advanceDueAt.toISOString(), balanceDueAt: payPlan.balanceDueAt.toISOString(), holdId: hold?.id ?? null,
      });
      return { bookingId: booking.id, alerts: [] as CreditAlertEvent[], replay: false };
    });

    this.webhooks.kick();
    await this.ledger.deliverCreditAlerts(out.alerts);
    const view = await this.getPartnerBooking(partnerId, out.bookingId);
    return out.replay ? { ...view, replayed: true } : view;
  }

  // ═════════════════════════════ on-request / custom ═════════════════════════════

  async createOnRequest(partnerId: string, userId: string, dto: OnRequestBookingDtoType) {
    return dto.kind === 'DEPARTURE' ? this.onRequestDeparture(partnerId, userId, dto) : this.onRequestCustom(partnerId, userId, dto);
  }

  private async onRequestDeparture(partnerId: string, userId: string, dto: Extract<OnRequestBookingDtoType, { kind: 'DEPARTURE' }>) {
    if (dto.travellers.length !== dto.paxCount) throw ApiError.badRequest(`Provide details for exactly ${dto.paxCount} traveller(s)`);

    const bookingId = await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      const { dep, allotments } = (await this.lockDepartures(tx, [dto.departureId])).get(dto.departureId) as LockedDeparturePair;
      const partner = await this.lockActivePartner(tx, partnerId);
      assertUsdSettlement(partner);

      const markup = dto.agentMarkup ? { amount: dto.agentMarkup, mode: dto.agentMarkupMode } : null;
      const { rate, inputs } = await this.priceFor(tx, partnerId, dep, dto.paxCount, markup, now);
      // On-request may be tailored, so only hard contract/departure rules block it (cut-off still applies).
      failOnPolicy(rate.reasons);
      const reqPkg = inputs.pkg as NonNullable<typeof inputs.pkg>;
      assertTravellerRules(toTravellerRows(dto.travellers), endDateFor(dep.departureDate, reqPkg.duration, reqPkg.durationType), reqPkg.title);

      const booking = await tx.createBooking(this.bookingData({
        partnerId, dep, pkg: inputs.pkg as NonNullable<typeof inputs.pkg>, rate, pax: dto.paxCount, travellers: toTravellerRows(dto.travellers),
        status: 'PENDING_APPROVAL', createdById: userId, method: dto.fundingMethod, markup: rate.agentMarkup, pickupDetails: [dto.pickupDetails, dto.specialRequirement && `Request: ${dto.specialRequirement}`].filter(Boolean).join(' | ') || null,
      }));

      // Best-effort seat hold while ops review; funds are NOT touched until approval.
      let held = false;
      const avail = computeAvailability(dep, allotments, partnerId, now);
      const holdEnds = now.getTime() + (inputs.tier?.slaResponseHours ?? 4) * 3_600_000;
      const expiresAt = new Date(rate.cutoffAt ? Math.min(holdEnds, rate.cutoffAt.getTime()) : holdEnds);
      if ((avail.available === null || avail.available >= dto.paxCount) && expiresAt.getTime() > now.getTime()) {
        const hold = await tx.createActiveHold({ partnerId, departureId: dep.id, seatsHeld: dto.paxCount, allotmentId: avail.allotmentId, expiresAt });
        await tx.linkHoldToBooking(hold.id, booking.id);
        await tx.adjustSeatCounters(dep.id, avail.allotmentId, +dto.paxCount, 0);
        held = true;
      }
      await this.audit(tx, { kind: 'partner', partnerId, userId }, 'booking.on_request_submitted', 'On-request booking submitted', booking.id, {
        partnerId, reference: bookingRef(booking.bookingNumber), departureId: dep.id, pax: dto.paxCount, netPayable: rate.netPayable.toString(), seatsHeld: held,
      });
      await this.openSla(tx, partnerId, { bookingId: booking.id }, `On-request booking ${bookingRef(booking.bookingNumber)}`, inputs.tier?.slaResponseHours ?? 4, now);
      return booking.id;
    });
    return this.getPartnerBooking(partnerId, bookingId);
  }

  private async onRequestCustom(partnerId: string, userId: string, dto: Extract<OnRequestBookingDtoType, { kind: 'CUSTOM' }>) {
    if (dto.fundingMethod === 'TRANSFER') throw ApiError.badRequest('Custom requests are settled from the wallet or credit line when approved');
    const id = await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      await this.lockActivePartner(tx, partnerId);
      const inputs = await tx.findPricingInputs(partnerId, dto.packageId);
      if (!inputs.pkg) throw new ApiError(404, 'Package not found');
      const custom = await tx.createCustomBooking({
        packageId: dto.packageId, startDate: dto.startDate, endDate: dto.endDate ?? null, numberOfTraveller: dto.travellers.length,
        arrivalDate: dto.arrivalDate ?? null, arrivalFlightNo: dto.arrivalFlightNo ?? null, airportPickup: dto.airportPickup,
        departureDate: dto.departureDate ?? null, departureFlightNo: dto.departureFlightNo ?? null, airportDropoff: dto.airportDropoff,
        travelInsurance: dto.travelInsurance, specialRequirement: dto.specialRequirement ?? null,
        channel: 'B2B', b2bPartnerId: partnerId, b2bStatus: 'PENDING_APPROVAL', b2bCreatedById: userId, fundingMethod: paymentOptionsCode(dto.fundingMethod),
        travellers: {
          create: toTravellerRows(dto.travellers).map((t) => ({
            fullName: t.fullName, gender: t.gender ?? 'N/A', email: t.email, dateOfBirth: t.dateOfBirth, nationality: t.nationality,
            countryCode: t.countryCode, mobileNumber: t.mobileNumber, passportNo: t.passportNo, isLead: t.isLead,
          })),
        },
      });
      await this.audit(tx, { kind: 'partner', partnerId, userId }, 'booking.on_request_submitted', 'Custom booking submitted', custom.id, {
        partnerId, kind: 'CUSTOM', packageId: dto.packageId, pax: dto.travellers.length,
      });
      await this.openSla(tx, partnerId, { customBookingId: custom.id }, `Custom booking request (${dto.travellers.length} pax)`, inputs.tier?.slaResponseHours ?? 4, now);
      return custom.id;
    });
    return this.getPartnerBooking(partnerId, id);
  }

  // ═════════════════════════════ approve / reject (admin) ═════════════════════════════

  async approve(adminId: string, id: string, dto: ApproveBookingDtoType) {
    const pre = await this.repository.findBooking(id);
    const out = pre ? await this.approveBooking(adminId, pre, dto) : await this.approveCustom(adminId, id, dto);
    this.webhooks.kick();
    await this.ledger.deliverCreditAlerts(out.alerts);
    return this.getAdminBooking(id);
  }

  private async approveBooking(adminId: string, pre: NonNullable<Awaited<ReturnType<B2BFinanceRepository['findBooking']>>>, dto: ApproveBookingDtoType) {
    if (pre.channel !== 'B2B' || !pre.b2bPartnerId || !pre.departureId) throw new ApiError(409, 'Not a B2B departure booking');
    const partnerId = pre.b2bPartnerId;
    const departureId = pre.departureId;
    return this.repository.withTransaction(async (tx) => {
      const now = new Date();
      const { dep, allotments } = (await this.lockDepartures(tx, [departureId])).get(departureId) as LockedDeparturePair;
      const partner = await this.lockActivePartner(tx, partnerId);
      assertUsdSettlement(partner);
      await tx.lockBooking(pre.id);
      const booking = await tx.findBooking(pre.id);
      if (!booking || booking.b2bStatus !== 'PENDING_APPROVAL') throw new ApiError(409, 'Booking is not awaiting approval');
      const pax = booking.numberOfTraveller;
      const net = new Dec((booking.netPayable ?? ZERO).toString());

      // Seats: convert the review-time hold if it exists, otherwise take seats now (or fail cleanly).
      const hold = await tx.findActiveHoldForBooking(booking.id);
      if (hold) {
        if (!(await tx.convertHold(hold.id, booking.id))) throw new ApiError(409, 'Hold is no longer active');
        await tx.adjustSeatCounters(dep.id, hold.allotmentId, -hold.seatsHeld, +hold.seatsHeld);
      } else {
        const avail = computeAvailability(dep, allotments, partnerId, now);
        if (avail.available !== null && avail.available < pax) throw new ApiError(409, `No seats left: only ${avail.available} available`);
        await tx.createConvertedHold({ partnerId, departureId, seatsHeld: pax, allotmentId: avail.allotmentId, expiresAt: now, bookingId: booking.id });
        await tx.adjustSeatCounters(dep.id, avail.allotmentId, 0, +pax);
      }

      const method = dto.fundingMethod ?? fundingFromCode(booking.paymentOptions);
      if (method === 'TRANSFER') {
        // Approved, but the seats are only confirmed once the advance is paid; the clock starts now.
        const tier = (await tx.findPricingInputs(partnerId, booking.packageId ?? '')).tier;
        const payPlan = planPayments(net, this.tierPlan(tier), booking.startDate, now);
        const waiting = await tx.updateBooking(booking.id, {
          b2bStatus: 'PENDING_PAYMENT', paymentOptions: paymentOptionsCode('TRANSFER'), b2bStatusReason: dto.note ?? null,
          advanceRequired: payPlan.advanceRequired.toString(), advanceDueAt: payPlan.advanceDueAt, balanceDueAt: payPlan.balanceDueAt,
        });
        await tx.upsertInvoice(booking.id, { invoiceAmount: net, invoicePayType: paymentOptionsCode('TRANSFER'), invoiceStatus: 0, invoiceNote: `Approved. Awaiting advance of ${payPlan.advanceRequired.toString()}`, transactionCode: `B2B-${booking.id}` });
        await this.closeSla(tx, { bookingId: booking.id }, now, { kind: 'admin', userId: adminId });
        await tx.enqueueWebhookEvent(partnerId, 'booking.approved', this.eventData(waiting, 'PENDING_PAYMENT', { note: dto.note ?? null }));
        await this.audit(tx, { kind: 'admin', userId: adminId }, 'booking.approved', 'On-request booking approved (awaiting advance)', booking.id, {
          partnerId, reference: bookingRef(booking.bookingNumber), netPayable: net.toString(), advanceRequired: payPlan.advanceRequired.toString(), advanceDueAt: payPlan.advanceDueAt.toISOString(),
        });
        return { alerts: [] as CreditAlertEvent[] };
      }
      const plan = planFunding(method as ImmediateFunding, partner, net);
      const s = await this.settle(tx, partner, plan, { type: 'BOOKING', id: booking.id }, `${bookingRef(booking.bookingNumber)} approved`, adminId);
      await this.recordImmediatePayment(tx, { id: booking.id, partnerId, net }, plan, s.entryIds, adminId);
      await tx.upsertInvoice(booking.id, {
        invoiceAmount: net, invoicePayType: paymentOptionsCode(method), invoiceStatus: 1,
        invoiceNote: `Approved. Settled from wallet ${plan.wallet.toString()} / credit ${plan.credit.toString()}`, transactionCode: `B2B-${s.entryIds[0] ?? booking.id}`,
      });
      const confirmed = await tx.updateBooking(booking.id, { b2bStatus: 'CONFIRMED', paymentOptions: paymentOptionsCode(method), b2bStatusReason: dto.note ?? null });
      await this.closeSla(tx, { bookingId: booking.id }, now, { kind: 'admin', userId: adminId });
      // An approved on-request booking is both "approved" (ops decision) and "confirmed" (final state).
      await tx.enqueueWebhookEvent(partnerId, 'booking.approved', this.eventData(confirmed, 'CONFIRMED', { note: dto.note ?? null }));
      await tx.enqueueWebhookEvent(partnerId, 'booking.confirmed', this.eventData(confirmed, 'CONFIRMED'));
      await this.audit(tx, { kind: 'admin', userId: adminId }, 'booking.approved', 'On-request booking approved', booking.id, {
        partnerId, reference: bookingRef(booking.bookingNumber), netPayable: net.toString(), wallet: plan.wallet.toString(), credit: plan.credit.toString(), ledgerEntryIds: s.entryIds,
      });
      return { alerts: s.alerts };
    });
  }

  private async approveCustom(adminId: string, id: string, dto: ApproveBookingDtoType) {
    const pre = await this.repository.findCustomBooking(id);
    if (!pre || pre.channel !== 'B2B' || !pre.b2bPartnerId) throw new ApiError(404, 'Booking not found');
    if (!dto.netPayable) throw ApiError.badRequest('netPayable (the agreed net amount) is required to approve a custom booking');
    const partnerId = pre.b2bPartnerId;
    const net = dto.netPayable;
    return this.repository.withTransaction(async (tx) => {
      const partner = await this.lockActivePartner(tx, partnerId);
      assertUsdSettlement(partner);
      await tx.lockCustomBooking(id);
      const custom = await tx.findCustomBooking(id);
      if (!custom || custom.b2bStatus !== 'PENDING_APPROVAL') throw new ApiError(409, 'Custom booking is not awaiting approval');
      const method = dto.fundingMethod ?? fundingFromCode(custom.fundingMethod);
      if (method === 'TRANSFER') throw ApiError.badRequest('Custom bookings are settled from the wallet or credit line');
      const plan = planFunding(method, partner, net);
      const s = await this.settle(tx, partner, plan, { type: 'CUSTOM_BOOKING', id }, 'Custom booking approved', adminId);
      await tx.updateCustomBooking(id, { b2bStatus: 'CONFIRMED', netPayable: net, fundingMethod: paymentOptionsCode(method), b2bStatusReason: dto.note ?? null });
      await this.closeSla(tx, { customBookingId: id }, new Date(), { kind: 'admin', userId: adminId });
      const evt: Prisma.InputJsonObject = { customBookingId: id, kind: 'CUSTOM', status: 'CONFIRMED', netPayable: net.toString(), travellers: custom.numberOfTraveller };
      await tx.enqueueWebhookEvent(partnerId, 'booking.approved', evt);
      await tx.enqueueWebhookEvent(partnerId, 'booking.confirmed', evt);
      await this.audit(tx, { kind: 'admin', userId: adminId }, 'booking.approved', 'Custom booking approved', id, {
        partnerId, kind: 'CUSTOM', netPayable: net.toString(), wallet: plan.wallet.toString(), credit: plan.credit.toString(), ledgerEntryIds: s.entryIds,
      });
      return { alerts: s.alerts };
    });
  }

  /** Staff ask the agency to fix something before they will approve. The note is shown to the agency; seats stay as they are. */
  async requestChanges(adminId: string, id: string, dto: RequestChangesDtoType) {
    const pre = await this.repository.findBooking(id);
    if (!pre || pre.channel !== 'B2B' || !pre.b2bPartnerId) throw new ApiError(404, 'Booking not found');
    const partnerId = pre.b2bPartnerId;
    await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      if (!b || b.b2bStatus !== 'PENDING_APPROVAL') throw new ApiError(409, 'Changes can only be requested on a booking awaiting approval');
      const updated = await tx.updateBooking(id, { b2bStatus: 'CHANGES_REQUESTED', b2bStatusReason: dto.message });
      await this.closeSla(tx, { bookingId: id }, now, { kind: 'admin', userId: adminId });
      await this.audit(tx, { kind: 'admin', userId: adminId }, 'booking.changes_requested', 'Changes requested on booking', id, { partnerId, reference: bookingRef(b.bookingNumber), message: dto.message });
      await tx.enqueueWebhookEvent(partnerId, 'booking.changes_requested', this.eventData(updated, 'CHANGES_REQUESTED', { message: dto.message }));
    });
    this.webhooks.kick();
    await this.notifyPartner(partnerId, `Changes needed on ${bookingRef(pre.bookingNumber)}`,
      `<p>We reviewed booking <strong>${bookingRef(pre.bookingNumber)}</strong> and need a change before we can approve it:</p><blockquote>${dto.message.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c] as string)}</blockquote><p>Update the booking in the partner portal and resubmit it.</p>`);
    return this.getAdminBooking(id);
  }

  /** The agency has made the changes: back into the approval queue, with a fresh response clock. */
  async resubmit(partnerId: string, userId: string, id: string, dto: ResubmitBookingDtoType, owner?: string) {
    const pre = await this.repository.findBooking(id);
    if (!pre || pre.channel !== 'B2B' || pre.b2bPartnerId !== partnerId) throw new ApiError(404, 'Booking not found');
    this.assertVisible(pre, owner);
    await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      await this.lockActivePartner(tx, partnerId);
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      if (!b || b.b2bStatus !== 'CHANGES_REQUESTED') throw new ApiError(409, 'This booking is not waiting for changes');
      await tx.updateBooking(id, { b2bStatus: 'PENDING_APPROVAL', b2bStatusReason: dto.message ? `Agency: ${dto.message}` : null });
      const tier = (await tx.findPricingInputs(partnerId, b.packageId ?? '')).tier;
      await this.openSla(tx, partnerId, { bookingId: id }, `Resubmitted ${bookingRef(b.bookingNumber)}`, tier?.slaResponseHours ?? 4, now);
      await this.audit(tx, { kind: 'partner', partnerId, userId }, 'booking.resubmitted', 'Booking resubmitted after changes', id, { partnerId, reference: bookingRef(b.bookingNumber), message: dto.message ?? null });
    });
    return this.getPartnerBooking(partnerId, id);
  }

  async reject(adminId: string, id: string, dto: RejectBookingDtoType) {
    const pre = await this.repository.findBooking(id);
    await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      if (pre) {
        if (pre.channel !== 'B2B') throw new ApiError(409, 'Not a B2B booking');
        await this.lockDepartures(tx, [pre.departureId]);
        await tx.lockBooking(id);
        const b = await tx.findBooking(id);
        if (!b || !['PENDING_APPROVAL', 'CHANGES_REQUESTED'].includes(b.b2bStatus ?? '')) throw new ApiError(409, 'Booking is not awaiting approval');
        await this.releaseBookingSeats(tx, id, now);
        const rejected = await tx.updateBooking(id, { b2bStatus: 'CANCELLED', b2bStatusReason: dto.reason });
        await this.closeSla(tx, { bookingId: id }, now, { kind: 'admin', userId: adminId });
        await this.audit(tx, { kind: 'admin', userId: adminId }, 'booking.rejected', 'On-request booking rejected', id, { partnerId: pre.b2bPartnerId, reason: dto.reason });
        if (pre.b2bPartnerId) await tx.enqueueWebhookEvent(pre.b2bPartnerId, 'booking.rejected', this.eventData(rejected, 'CANCELLED', { reason: dto.reason }));
        return;
      }
      await tx.lockCustomBooking(id);
      const c = await tx.findCustomBooking(id);
      if (!c || c.channel !== 'B2B') throw new ApiError(404, 'Booking not found');
      if (c.b2bStatus !== 'PENDING_APPROVAL') throw new ApiError(409, 'Custom booking is not awaiting approval');
      await tx.updateCustomBooking(id, { b2bStatus: 'CANCELLED', b2bStatusReason: dto.reason });
      await this.closeSla(tx, { customBookingId: id }, now, { kind: 'admin', userId: adminId });
      await this.audit(tx, { kind: 'admin', userId: adminId }, 'booking.rejected', 'Custom booking rejected', id, { partnerId: c.b2bPartnerId, kind: 'CUSTOM', reason: dto.reason });
      if (c.b2bPartnerId) await tx.enqueueWebhookEvent(c.b2bPartnerId, 'booking.rejected', { customBookingId: id, kind: 'CUSTOM', status: 'CANCELLED', reason: dto.reason });
    });
    this.webhooks.kick();
    return this.getAdminBooking(id);
  }

  // ═════════════════════════════ cancellation ═════════════════════════════

  async cancel(actor: Actor, id: string, dto: CancelBookingDtoType | AdminCancelDtoType) {
    const pre = await this.repository.findBooking(id);
    if (!pre) return this.cancelCustom(actor, id, dto.reason);
    if (pre.channel !== 'B2B' || !pre.b2bPartnerId) throw new ApiError(404, 'Booking not found');
    if (actor.kind === 'partner' && pre.b2bPartnerId !== actor.partnerId) throw new ApiError(404, 'Booking not found'); // tenant isolation
    if (actor.kind === 'partner') this.assertVisible(pre, actor.ownOnly ? actor.userId : undefined);
    const partnerId = pre.b2bPartnerId;
    const override = 'penaltyAmount' in dto && actor.kind === 'admin' ? dto.penaltyAmount : undefined;

    const out = await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      await this.lockDepartures(tx, [pre.departureId]);
      const partner = await tx.lockPartner(partnerId);
      if (!partner) throw new ApiError(404, 'Partner not found');
      if (actor.kind === 'partner' && partner.status !== 'ACTIVE') throw new ApiError(403, 'Partner account is not active');
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      if (!b) throw new ApiError(404, 'Booking not found');
      if (b.b2bStatus === 'CANCELLED' || b.b2bStatus === 'EXPIRED') throw new ApiError(409, 'Booking is already cancelled');

      const reason = dto.reason ?? 'Cancelled';
      let refundInfo = { base: ZERO, penalty: ZERO, refund: ZERO, wallet: ZERO, credit: ZERO, penaltyPct: 0 };
      let alerts: CreditAlertEvent[] = [];

      let moneyUpdate: Prisma.BookingUncheckedUpdateInput = {};
      const held = new Dec(b.amountPaid.toString());
      if (b.b2bStatus === 'PENDING_APPROVAL' || held.lte(0)) {
        await this.releaseBookingSeats(tx, id, now); // nothing was charged yet
        moneyUpdate = { paymentStatus: 'UNPAID' };
      } else {
        const days = daysUntil(b.startDate, now);
        if (actor.kind === 'partner' && days < 0) throw new ApiError(409, 'The departure date has passed; contact support to cancel');
        const settled = this.withManual(summariseSettlement(await tx.findBookingLedger(id)), held);
        const base = held;
        const pct = penaltyPctFor(days);
        const penalty = override ? override : round2(base.times(pct).dividedBy(100));
        if (penalty.gt(base)) throw ApiError.badRequest('Penalty cannot exceed the amount paid');
        const refundAmt = base.minus(penalty);
        const r = await this.refund(tx, partner, refundAmt, settled, { type: 'BOOKING', id }, `${bookingRef(b.bookingNumber)} cancelled`, actor.userId);
        alerts = r.alerts;
        refundInfo = { base, penalty, refund: refundAmt, wallet: r.wallet, credit: r.credit, penaltyPct: override ? -1 : pct };
        await this.recordRefundRows(tx, { bookingId: id, partnerId }, r, actor.userId, 'Cancellation refund');
        // What the agency keeps paying for (the penalty) stays on the booking; a refund of everything leaves nothing held.
        moneyUpdate = refundAmt.gt(0)
          ? { amountPaid: penalty.toString(), paymentStatus: derivePaymentStatus(new Dec((b.netPayable ?? ZERO).toString()), penalty, true) }
          : {};
        await this.releaseBookingSeats(tx, id, now);
        if (b.invoice) {
          await tx.upsertInvoice(id, { invoiceAmount: penalty, invoicePayType: b.invoice.invoicePayType, invoiceStatus: b.invoice.invoiceStatus, transactionCode: b.invoice.transactionCode, invoiceNote: `Cancelled. Refunded ${refundAmt.toString()}, retained ${penalty.toString()}` });
        }
      }
      // A pending amendment is moot once the booking is cancelled.
      const pendingAmendment = await tx.findPendingAmendment(id);
      if (pendingAmendment) await tx.resolveAmendment(pendingAmendment.id, { status: 'REJECTED', resolutionNote: 'Booking cancelled', resolvedAt: now, resolvedById: actor.userId });

      const cancelled = await tx.updateBooking(id, { b2bStatus: 'CANCELLED', b2bStatusReason: reason, ...moneyUpdate });
      await this.closeSla(tx, { bookingId: id }, now, actor);
      await tx.enqueueWebhookEvent(partnerId, 'booking.cancelled', this.eventData(cancelled, 'CANCELLED', {
        reason, cancelledBy: actor.kind, penalty: refundInfo.penalty.toString(), refund: refundInfo.refund.toString(),
      }));
      await this.audit(tx, actor, 'booking.cancelled', 'B2B booking cancelled', id, {
        partnerId, reference: bookingRef(b.bookingNumber), reason, paid: refundInfo.base.toString(), penalty: refundInfo.penalty.toString(), refund: refundInfo.refund.toString(),
        refundToWallet: refundInfo.wallet.toString(), refundToCredit: refundInfo.credit.toString(),
      });
      return { alerts, refundInfo };
    });
    this.webhooks.kick();
    await this.ledger.deliverCreditAlerts(out.alerts);
    const view = actor.kind === 'partner' ? await this.getPartnerBooking(actor.partnerId, id) : await this.getAdminBooking(id);
    return {
      ...view,
      cancellation: {
        amountPaid: out.refundInfo.base, penalty: out.refundInfo.penalty, refund: out.refundInfo.refund,
        refundedToWallet: out.refundInfo.wallet, refundedToCredit: out.refundInfo.credit,
        penaltyPct: out.refundInfo.penaltyPct >= 0 ? out.refundInfo.penaltyPct : null,
      },
    };
  }

  private async cancelCustom(actor: Actor, id: string, reason?: string) {
    const pre = await this.repository.findCustomBooking(id);
    if (!pre || pre.channel !== 'B2B' || !pre.b2bPartnerId) throw new ApiError(404, 'Booking not found');
    if (actor.kind === 'partner' && pre.b2bPartnerId !== actor.partnerId) throw new ApiError(404, 'Booking not found');
    if (actor.kind === 'partner') this.assertVisible(pre, actor.ownOnly ? actor.userId : undefined);
    await this.repository.withTransaction(async (tx) => {
      await tx.lockCustomBooking(id);
      const c = await tx.findCustomBooking(id);
      if (!c || c.b2bStatus !== 'PENDING_APPROVAL') throw new ApiError(409, 'Only a custom booking awaiting approval can be cancelled here; contact support');
      await tx.updateCustomBooking(id, { b2bStatus: 'CANCELLED', b2bStatusReason: reason ?? 'Cancelled' });
      await this.closeSla(tx, { customBookingId: id }, new Date(), actor);
      await this.audit(tx, actor, 'booking.cancelled', 'Custom booking cancelled', id, { partnerId: c.b2bPartnerId, kind: 'CUSTOM', reason: reason ?? null });
      if (c.b2bPartnerId) await tx.enqueueWebhookEvent(c.b2bPartnerId, 'booking.cancelled', { customBookingId: id, kind: 'CUSTOM', status: 'CANCELLED', reason: reason ?? null, cancelledBy: actor.kind });
    });
    this.webhooks.kick();
    return actor.kind === 'partner' ? this.getPartnerBooking(actor.partnerId, id) : this.getAdminBooking(id);
  }

  // ═════════════════════════════ amendments ═════════════════════════════

  async requestAmendment(partnerId: string, userId: string, id: string, dto: AmendBookingDtoType, owner?: string) {
    const pre = await this.repository.findBooking(id);
    if (!pre || pre.channel !== 'B2B' || pre.b2bPartnerId !== partnerId) throw new ApiError(404, 'Booking not found');
    this.assertVisible(pre, owner);

    await this.repository.withTransaction(async (tx) => {
      await this.lockActivePartner(tx, partnerId);
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      if (!b || b.b2bStatus !== 'CONFIRMED') throw new ApiError(409, 'Only a confirmed booking can be amended (and not while another amendment is pending)');
      if (await tx.findPendingAmendment(id)) throw new ApiError(409, 'An amendment is already pending');

      const newPax = dto.changes.paxCount ?? b.numberOfTraveller;
      if (dto.changes.travellers && dto.changes.travellers.length !== newPax) throw ApiError.badRequest(`Provide details for exactly ${newPax} traveller(s)`);
      if (dto.changes.paxCount !== undefined && dto.changes.paxCount !== b.numberOfTraveller && !dto.changes.travellers && b.travellers.length !== newPax) {
        throw ApiError.badRequest('When changing the number of travellers, send the full updated traveller list');
      }
      if (dto.changes.departureId) {
        const target = await tx.findDepartureFull(dto.changes.departureId);
        if (!target || target.packageId !== b.packageId) throw new ApiError(404, 'Target departure not found for this package');
      }
      const payload: Prisma.InputJsonValue = {
        ...(dto.changes.paxCount !== undefined ? { paxCount: dto.changes.paxCount } : {}),
        ...(dto.changes.departureId ? { departureId: dto.changes.departureId } : {}),
        ...(dto.changes.travellers
          ? { travellers: dto.changes.travellers.map((t) => ({ ...t, dateOfBirth: t.dateOfBirth ? t.dateOfBirth.toISOString() : undefined })) }
          : {}),
      };
      const amendment = await tx.createAmendment({ bookingId: id, reason: dto.reason, payload, requestedById: userId });
      await tx.updateBooking(id, { b2bStatus: 'AMENDMENT_REQUESTED' });
      const tier = (await tx.findPricingInputs(partnerId, b.packageId ?? '')).tier;
      await this.openSla(tx, partnerId, { bookingId: id }, `Amendment request ${bookingRef(b.bookingNumber)}`, tier?.slaResponseHours ?? 4, new Date());
      await this.audit(tx, { kind: 'partner', partnerId, userId }, 'booking.amendment_requested', 'Amendment requested', id, {
        partnerId, amendmentId: amendment.id, reason: dto.reason, changes: Object.keys(dto.changes),
      });
    });
    return this.getPartnerBooking(partnerId, id);
  }

  async resolveAmendment(adminId: string, id: string, dto: ResolveAmendmentDtoType) {
    const pre = await this.repository.findBooking(id);
    if (!pre || pre.channel !== 'B2B' || !pre.b2bPartnerId || !pre.departureId) throw new ApiError(404, 'Booking not found');
    const partnerId = pre.b2bPartnerId;
    const pending = pre.amendments.find((a) => a.status === 'PENDING');
    if (!pending) throw new ApiError(409, 'No pending amendment on this booking');
    const payload = AmendmentPayload.parse(pending.payload);
    const newDepartureId = payload.departureId ?? pre.departureId;

    const out = await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      const locks = await this.lockDepartures(tx, [pre.departureId, newDepartureId]);
      const partner = await tx.lockPartner(partnerId);
      if (!partner) throw new ApiError(404, 'Partner not found');
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      const amendment = b?.amendments.find((a) => a.id === pending.id);
      if (!b || b.b2bStatus !== 'AMENDMENT_REQUESTED' || amendment?.status !== 'PENDING') throw new ApiError(409, 'Amendment is no longer pending');

      if (dto.action === 'REJECT') {
        await tx.resolveAmendment(pending.id, { status: 'REJECTED', resolutionNote: dto.note ?? null, resolvedAt: now, resolvedById: adminId });
        await tx.updateBooking(id, { b2bStatus: 'CONFIRMED' });
        await this.closeSla(tx, { bookingId: id }, now, { kind: 'admin', userId: adminId });
        await this.audit(tx, { kind: 'admin', userId: adminId }, 'booking.amendment_resolved', 'Amendment rejected', id, { partnerId, amendmentId: pending.id, outcome: 'REJECTED', note: dto.note ?? null });
        return { alerts: [] as CreditAlertEvent[], delta: ZERO, orphanFiles: [] as string[] };
      }

      assertUsdSettlement(partner);
      const oldNet = new Dec((b.netPayable ?? ZERO).toString());
      const newPax = payload.paxCount ?? b.numberOfTraveller;
      const seatsChange = newPax !== b.numberOfTraveller || newDepartureId !== b.departureId;

      let depPair = locks.get(newDepartureId) as LockedDeparturePair;
      let allotmentId: string | null = null;
      if (seatsChange) {
        // Release then re-take inside this transaction: if the new seats aren't available the whole amendment rolls back.
        await this.releaseBookingSeats(tx, id, now);
        depPair = await this.reloadDeparture(tx, newDepartureId);
        const avail = computeAvailability(depPair.dep, depPair.allotments, partnerId, now);
        if (avail.available !== null && avail.available < newPax) throw new ApiError(409, `Cannot amend: only ${avail.available} seat(s) available on the target departure`);
        allotmentId = avail.allotmentId;
      }

      const markup = { amount: new Dec((b.agentMarkup ?? ZERO).toString()), mode: 'TOTAL' as MarkupMode };
      const { rate, inputs } = await this.priceFor(tx, partnerId, depPair.dep, newPax, markup, now);
      failOnPolicy(rate.reasons, ['CUTOFF_PASSED']); // ops approval may override the booking cut-off
      const newNet = rate.netPayable;
      const delta = round2(newNet.minus(oldNet));

      // Wallet/credit bookings are paid in full, so a price rise is charged now. A transfer booking just owes more
      // (a bigger balance). A price drop refunds whatever is now held above the new price.
      const method = fundingFromCode(b.paymentOptions);
      const held = new Dec(b.amountPaid.toString());
      let newHeld = held;
      let alerts: CreditAlertEvent[] = [];
      if (delta.gt(0) && method !== 'TRANSFER') {
        const plan = planFunding(method as ImmediateFunding, partner, delta);
        const s = await this.settle(tx, partner, plan, { type: 'AMENDMENT', id: pending.id }, `${bookingRef(b.bookingNumber)} amendment`, adminId);
        alerts = s.alerts;
        newHeld = held.plus(delta);
        let i = 0;
        if (plan.wallet.gt(0)) await this.recordPayment(tx, { bookingId: id, partnerId, direction: 'IN', source: 'WALLET', amount: plan.wallet, ledgerEntryId: s.entryIds[i++] ?? null, userId: adminId, note: 'Amendment' });
        if (plan.credit.gt(0)) await this.recordPayment(tx, { bookingId: id, partnerId, direction: 'IN', source: 'CREDIT', amount: plan.credit, ledgerEntryId: s.entryIds[i++] ?? null, userId: adminId, note: 'Amendment' });
      } else if (delta.lt(0)) {
        const refundable = Dec.max(ZERO, held.minus(newNet));
        if (refundable.gt(0)) {
          const settled = this.withManual(summariseSettlement(await tx.findBookingLedger(id)), held);
          const r = await this.refund(tx, partner, refundable, settled, { type: 'AMENDMENT', id: pending.id }, `${bookingRef(b.bookingNumber)} amendment`, adminId);
          alerts = r.alerts;
          newHeld = held.minus(refundable);
          await this.recordRefundRows(tx, { bookingId: id, partnerId }, r, adminId, 'Amendment refund');
        }
      }

      if (seatsChange) {
        await tx.createConvertedHold({ partnerId, departureId: newDepartureId, seatsHeld: newPax, allotmentId, expiresAt: now, bookingId: id });
        await tx.adjustSeatCounters(newDepartureId, allotmentId, 0, +newPax);
      }
      let orphanFiles: string[] = [];
      if (payload.travellers) {
        const rows = toTravellerRows(payload.travellers);
        assertTravellerRules(rows, endDateFor(depPair.dep.departureDate, (inputs.pkg as NonNullable<typeof inputs.pkg>).duration, (inputs.pkg as NonNullable<typeof inputs.pkg>).durationType), (inputs.pkg as NonNullable<typeof inputs.pkg>).title);
        orphanFiles = await tx.findTravellerDocKeys(id); // uploaded documents belong to the old traveller rows
        await tx.replaceTravellers(id, rows);
      }

      const pkg = inputs.pkg as NonNullable<typeof inputs.pkg>;
      await tx.updateBooking(id, {
        b2bStatus: 'CONFIRMED', numberOfTraveller: newPax, departureId: newDepartureId, startDate: depPair.dep.departureDate,
        endDate: endDateFor(depPair.dep.departureDate, pkg.duration, pkg.durationType),
        totalPrice: rate.grossAmount.plus(rate.agentMarkup), commissionAmount: rate.commissionAmount, netPayable: newNet,
        amountPaid: newHeld.toString(), paymentStatus: derivePaymentStatus(newNet, newHeld, false),
        ...(b.advanceRequired ? { advanceRequired: Dec.min(new Dec(b.advanceRequired.toString()), newNet).toString() } : {}),
        // Moving to another departure moves the balance due date with it.
        ...(b.advanceRequired && newDepartureId !== b.departureId ? { balanceDueAt: new Date(depPair.dep.departureDate.getTime() - this.tierPlan(inputs.tier).balanceDueDays * DAY_MS) } : {}),
      });
      if (b.invoice) {
        await tx.upsertInvoice(id, { invoiceAmount: newNet, invoicePayType: b.invoice.invoicePayType, invoiceStatus: b.invoice.invoiceStatus, transactionCode: b.invoice.transactionCode, invoiceNote: `Amended; price change ${delta.toString()}` });
      }
      await tx.resolveAmendment(pending.id, { status: 'APPROVED', priceDelta: delta, resolutionNote: dto.note ?? null, resolvedAt: now, resolvedById: adminId });
      await this.closeSla(tx, { bookingId: id }, now, { kind: 'admin', userId: adminId });
      await this.audit(tx, { kind: 'admin', userId: adminId }, 'booking.amendment_resolved', 'Amendment approved', id, {
        partnerId, amendmentId: pending.id, outcome: 'APPROVED', oldNet: oldNet.toString(), newNet: newNet.toString(), delta: delta.toString(), pax: newPax, departureId: newDepartureId,
      });
      return { alerts, delta, orphanFiles };
    });
    await this.travellerFiles.removeQuietly(out.orphanFiles);
    await this.ledger.deliverCreditAlerts(out.alerts);
    return { ...(await this.getAdminBooking(id)), priceDelta: out.delta };
  }

  /** Dashboard: total owed, what is late, and the next payments to make. */
  async paymentsDue(partnerId: string, owner?: string) {
    const now = new Date();
    const rows = (await this.repository.findOpenDues(partnerId, 200, owner)).map((b) => {
      const sum = this.paymentSummary(b);
      // While the advance is outstanding that is the deadline that matters; afterwards it is the balance date.
      const dueAt = b.b2bStatus === 'PENDING_PAYMENT' ? b.advanceDueAt : b.balanceDueAt;
      return { id: b.id, reference: bookingRef(b.bookingNumber), packageTitle: b.package?.title ?? null, status: b.b2bStatus, startDate: b.startDate, dueAt, amountDue: b.b2bStatus === 'PENDING_PAYMENT' ? sum.advanceOutstanding : sum.outstanding, outstanding: sum.outstanding, overdue: sum.overdue };
    });
    const total = rows.reduce((a, r) => a.plus(r.outstanding), ZERO);
    const soon = new Date(now.getTime() + 7 * DAY_MS);
    return {
      outstandingTotal: total, bookingsOwing: rows.length, overdueCount: rows.filter((r) => r.overdue).length,
      dueWithin7Days: rows.filter((r) => r.dueAt && r.dueAt.getTime() <= soon.getTime()).length,
      upcoming: [...rows].filter((r) => r.dueAt).sort((a, b) => (a.dueAt as Date).getTime() - (b.dueAt as Date).getTime()).slice(0, 6),
    };
  }

  // ═════════════════════════════ scheduled payment lifecycle ═════════════════════════════

  private async notifyPartner(partnerId: string, subject: string, html: string): Promise<void> {
    try {
      for (const to of await this.repository.findPartnerNotifyEmails(partnerId)) void sendMail({ to, subject, html });
    } catch {
      // a notification problem must never undo a state change
    }
  }

  /**
   * Releases a PENDING_PAYMENT booking whose advance never arrived (unless a receipt is awaiting verification),
   * returning any partial payment to the wallet in full — no penalty, the agency did nothing wrong.
   */
  async expireUnpaid(id: string): Promise<boolean> {
    const pre = await this.repository.findBooking(id);
    if (!pre || !pre.departureId || !pre.b2bPartnerId) return false;
    const partnerId = pre.b2bPartnerId;
    const done = await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      await this.lockDepartures(tx, [pre.departureId]);
      const partner = await tx.lockPartner(partnerId);
      if (!partner) return null;
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      if (!b || b.b2bStatus !== 'PENDING_PAYMENT' || !b.advanceDueAt || b.advanceDueAt.getTime() > now.getTime()) return null;
      if ((await tx.findPendingProofCount(id)) > 0) return null; // a receipt is being verified: keep the seats

      const held = new Dec(b.amountPaid.toString());
      let alerts: CreditAlertEvent[] = [];
      if (held.gt(0)) {
        const settled = this.withManual(summariseSettlement(await tx.findBookingLedger(id)), held);
        const r = await this.refund(tx, partner, held, settled, { type: 'BOOKING', id }, `${bookingRef(b.bookingNumber)} released (advance not received)`, 'system');
        alerts = r.alerts;
        await this.recordRefundRows(tx, { bookingId: id, partnerId }, r, 'system', 'Released: advance not received in time');
      }
      await this.releaseBookingSeats(tx, id, now);
      const expired = await tx.updateBooking(id, {
        b2bStatus: 'EXPIRED', b2bStatusReason: 'The advance payment was not received in time', amountPaid: 0, paymentStatus: held.gt(0) ? 'REFUNDED' : 'UNPAID',
      });
      await tx.enqueueWebhookEvent(partnerId, 'booking.expired', this.eventData(expired, 'EXPIRED', { reason: 'advance_not_received', refunded: held.toString() }));
      await this.audit(tx, { kind: 'system', userId: 'payment-sweeper' }, 'booking.expired_unpaid', 'Booking released: advance not received', id, {
        partnerId, reference: bookingRef(b.bookingNumber), refunded: held.toString(),
      });
      return { alerts, ref: bookingRef(b.bookingNumber), refunded: held.toString() };
    });
    if (!done) return false;
    this.webhooks.kick();
    await this.ledger.deliverCreditAlerts(done.alerts);
    await this.notifyPartner(partnerId, `Booking ${done.ref} was released`,
      `<p>Booking <strong>${done.ref}</strong> was released because the advance payment was not received in time.</p>${done.refunded !== '0' ? `<p>${done.refunded} USD already received was returned to your wallet.</p>` : ''}<p>You can book again from the catalog.</p>`);
    return true;
  }

  /** Balance reminders at 30 / 15 / 7 days before the balance is due, and once more when it is due or late. */
  async remindBalanceDue(now: Date): Promise<number> {
    const THRESHOLDS = [30, 15, 7, 0];
    let sent = 0;
    for (const c of await this.repository.findWithBalanceDue(500)) {
      if (!c.balanceDueAt || !c.b2bPartnerId) continue;
      const daysLeft = Math.ceil((c.balanceDueAt.getTime() - now.getTime()) / DAY_MS);
      const due = THRESHOLDS.filter((t) => daysLeft <= t && (c.lastReminderDays === null || t < c.lastReminderDays)).pop();
      if (due === undefined) continue;
      const partnerId = c.b2bPartnerId;
      const owed = await this.repository.withTransaction(async (tx) => {
        await tx.lockBooking(c.id);
        const b = await tx.findBooking(c.id);
        if (!b || !['CONFIRMED', 'AMENDMENT_REQUESTED'].includes(b.b2bStatus ?? '') || (b.lastReminderDays !== null && due >= b.lastReminderDays)) return null;
        await tx.updateBooking(c.id, { lastReminderDays: due });
        const outstanding = new Dec((b.netPayable ?? ZERO).toString()).minus(new Dec(b.amountPaid.toString()));
        if (outstanding.lte(0)) return null;
        await this.audit(tx, { kind: 'system', userId: 'payment-sweeper' }, 'booking.payment_reminder', 'Balance reminder sent', c.id, { partnerId, reference: bookingRef(b.bookingNumber), threshold: due, outstanding: outstanding.toString() });
        return outstanding;
      });
      if (!owed) continue;
      const when = c.balanceDueAt.toISOString().slice(0, 10);
      await this.notifyPartner(partnerId, due === 0 ? `Payment due: ${bookingRef(c.bookingNumber)}` : `Payment reminder: ${bookingRef(c.bookingNumber)}`,
        `<p>Booking <strong>${bookingRef(c.bookingNumber)}</strong> has <strong>${owed.toString()} USD</strong> outstanding${due === 0 ? ` — the balance was due on ${when}` : `, due on ${when}`}.</p><p>Pay from your wallet or submit a transfer receipt in the partner portal.</p>`);
      sent += 1;
    }
    return sent;
  }

  /** Confirmed bookings whose trip has ended become COMPLETED. */
  async completeDeparted(now: Date): Promise<number> {
    let n = 0;
    for (const c of await this.repository.findDeparted(now, 500)) {
      const ok = await this.repository.withTransaction(async (tx) => {
        await tx.lockBooking(c.id);
        const b = await tx.findBooking(c.id);
        if (!b || b.b2bStatus !== 'CONFIRMED' || b.endDate.getTime() >= now.getTime()) return false;
        await tx.updateBooking(c.id, { b2bStatus: 'COMPLETED' });
        await this.audit(tx, { kind: 'system', userId: 'payment-sweeper' }, 'booking.completed', 'Booking completed', c.id, { partnerId: c.b2bPartnerId, reference: bookingRef(b.bookingNumber) });
        return true;
      });
      if (ok) n += 1;
    }
    return n;
  }

  /** One pass of all three jobs (each is idempotent, so overlapping runs are harmless). */
  async sweepPayments(now = new Date()): Promise<{ expired: number; reminded: number; completed: number }> {
    let expired = 0;
    for (const c of await this.repository.findUnpaidPastDeadline(now, 200)) if (await this.expireUnpaid(c.id)) expired += 1;
    return { expired, reminded: await this.remindBalanceDue(now), completed: await this.completeDeparted(now) };
  }

  // ═════════════════════════════ reads ═════════════════════════════

  /** Another user's booking is indistinguishable from a missing one when the viewer is limited to their own. */
  private assertVisible(row: { b2bCreatedById: string | null }, owner: string | undefined): void {
    if (owner && row.b2bCreatedById !== owner) throw new ApiError(404, 'Booking not found');
  }

  /** What is still owed and whether the balance is late — derived, never stored. */
  private paymentSummary(b: { netPayable: Prisma.Decimal | null; amountPaid: Prisma.Decimal; advanceRequired: Prisma.Decimal | null; paymentStatus: BookingPaymentStatus | null; b2bStatus: string | null; balanceDueAt: Date | null }) {
    const net = new Dec((b.netPayable ?? ZERO).toString());
    const paid = new Dec(b.amountPaid.toString());
    const open = b.b2bStatus === 'PENDING_PAYMENT' || b.b2bStatus === 'CONFIRMED' || b.b2bStatus === 'AMENDMENT_REQUESTED';
    const outstanding = open ? Dec.max(ZERO, net.minus(paid)) : ZERO;
    const advanceOutstanding = open && b.advanceRequired ? Dec.max(ZERO, new Dec(b.advanceRequired.toString()).minus(paid)) : ZERO;
    return { outstanding, advanceOutstanding, overdue: isOverdue(b, new Date()) };
  }

  private async bookingView<T extends {
    id: string; bookingNumber: number; netPayable: Prisma.Decimal | null; amountPaid: Prisma.Decimal; advanceRequired: Prisma.Decimal | null; paymentStatus: BookingPaymentStatus | null;
    b2bStatus: string | null; balanceDueAt: Date | null; endDate: Date; package: { title: string } | null;
    travellers: { id: string; nationality: string; dateOfBirth: Date | null; passportNo: string | null; passportExpiry: Date | null; idType: string | null }[];
  }>(b: T) {
    const [ledger, payments, proofs, docs] = await Promise.all([
      this.repository.findBookingLedgerRead(b.id), this.repository.findBookingPaymentsRead(b.id), this.repository.findProofsForBookingRead(b.id), this.repository.findTravellerDocsRead(b.id),
    ]);
    const settlement = this.withManual(summariseSettlement(ledger), new Dec(b.amountPaid.toString()));
    const title = b.package?.title ?? '';
    // Per pilgrim: uploaded files, what is still missing for this trip, and problems worth flagging.
    const travellers = b.travellers.map((t) => {
      const mine = docs.filter((d) => d.travellerId === t.id);
      const issues: TravellerIssue[] = travellerIssues(t, { endDate: b.endDate, packageTitle: title });
      return { ...t, documents: mine, requiredDocs: requiredDocTypes(t, title), missingDocs: missingDocTypes(t, title, mine.map((d) => d.docType)), issues };
    });
    const ready = travellers.filter((t) => t.missingDocs.length === 0 && !t.issues.some((i) => i.code === 'DETAILS_MISSING')).length;
    return { kind: 'BOOKING' as const, ...b, travellers, docsReady: { ready, total: travellers.length }, reference: bookingRef(b.bookingNumber), settlement, ledger, payments, proofs, ...this.paymentSummary(b) };
  }

  async getPartnerBooking(partnerId: string, id: string, owner?: string) {
    const b = await this.repository.findBooking(id);
    if (b && b.channel === 'B2B' && b.b2bPartnerId === partnerId) { this.assertVisible(b, owner); return this.bookingView(b); }
    const c = await this.repository.findCustomBooking(id);
    if (c && c.channel === 'B2B' && c.b2bPartnerId === partnerId) { this.assertVisible(c, owner); return { kind: 'CUSTOM' as const, ...c }; }
    throw new ApiError(404, 'Booking not found'); // another tenant's id is indistinguishable from a missing one
  }

  async getAdminBooking(id: string) {
    const b = await this.repository.findBooking(id);
    if (b && b.channel === 'B2B') return this.bookingView(b);
    const c = await this.repository.findCustomBooking(id);
    if (c && c.channel === 'B2B') return { kind: 'CUSTOM' as const, ...c };
    throw new ApiError(404, 'Booking not found');
  }

  private paymentFilter(dto: ListBookingsQueryDtoType): Prisma.BookingWhereInput {
    return {
      ...(dto.packageId ? { packageId: dto.packageId } : {}),
      ...(dto.departureId ? { departureId: dto.departureId } : {}),
      ...(dto.from || dto.to ? { createdAt: { ...(dto.from ? { gte: new Date(`${dto.from}T00:00:00.000Z`) } : {}), ...(dto.to ? { lte: new Date(`${dto.to}T23:59:59.999Z`) } : {}) } } : {}),
      ...(dto.paymentStatus ? { paymentStatus: dto.paymentStatus } : {}),
      ...(dto.overdue ? { balanceDueAt: { lt: new Date() }, paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] }, b2bStatus: { in: ['PENDING_PAYMENT', 'CONFIRMED', 'AMENDMENT_REQUESTED'] } } : {}),
    };
  }

  async listPartner(partnerId: string, dto: ListBookingsQueryDtoType, owner?: string) {
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    if (dto.kind === 'CUSTOM') {
      const where: Prisma.CustomBookingWhereInput = { ...(dto.status ? { b2bStatus: dto.status } : {}), ...(owner ? { b2bCreatedById: owner } : {}) };
      const { items, total } = await this.repository.listPartnerCustomBookings(partnerId, where, pagination.skip, pagination.take);
      return PaginationDto.create({ items: items.map((c) => ({ kind: 'CUSTOM' as const, ...c })), page: pagination.page, perPage: pagination.perPage, total });
    }
    const where: Prisma.BookingWhereInput = { ...(dto.status ? { b2bStatus: dto.status } : {}), ...(owner ? { b2bCreatedById: owner } : {}), ...this.paymentFilter(dto), ...(dto.q ? { OR: searchWhere(dto.q) } : {}) };
    const { items, total } = await this.repository.listPartnerBookings(partnerId, where, pagination.skip, pagination.take);
    return PaginationDto.create({ items: items.map((b) => ({ kind: 'BOOKING' as const, ...b, reference: bookingRef(b.bookingNumber), ...this.paymentSummary(b) })), page: pagination.page, perPage: pagination.perPage, total });
  }

  async listAdmin(dto: ListBookingsQueryDtoType) {
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    if (dto.kind === 'CUSTOM') {
      const where: Prisma.CustomBookingWhereInput = { ...(dto.status ? { b2bStatus: dto.status } : {}), ...(dto.partnerId ? { b2bPartnerId: dto.partnerId } : {}) };
      const { items, total } = await this.repository.listAdminCustomBookings(where, pagination.skip, pagination.take);
      return PaginationDto.create({ items: items.map((c) => ({ kind: 'CUSTOM' as const, ...c })), page: pagination.page, perPage: pagination.perPage, total });
    }
    const where: Prisma.BookingWhereInput = {
      ...(dto.status ? { b2bStatus: dto.status } : {}), ...(dto.partnerId ? { b2bPartnerId: dto.partnerId } : {}), ...this.paymentFilter(dto), ...(dto.q ? { OR: searchWhere(dto.q) } : {}),
    };
    const { items, total } = await this.repository.listAdminBookings(where, pagination.skip, pagination.take);
    return PaginationDto.create({ items: items.map((b) => ({ kind: 'BOOKING' as const, ...b, reference: bookingRef(b.bookingNumber), ...this.paymentSummary(b) })), page: pagination.page, perPage: pagination.perPage, total });
  }
}
