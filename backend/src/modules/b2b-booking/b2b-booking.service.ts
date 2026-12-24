import {
  Prisma,
  type B2BPaymentStatus as BookingPaymentStatus,
} from "@prisma/client";
import { randomUUID } from "crypto";
import { z } from "zod";
import { ApiError } from "../../common/exceptions/api-error";
import {
  PaginationDto,
  PaginationQueryDto,
} from "../../common/dto/pagination.dto";
import { buildAuditEntry, type B2BAuditAction } from "../b2b-common/b2b-audit";
import { BASE_CATALOG_CURRENCY, Dec, ZERO, round2 } from "../b2b-common/b2b-money";
import {
  B2BFinanceRepository,
  DUE_STATUSES,
  FinanceTx,
} from "../b2b-finance/b2b-finance.repository";
import {
  B2BLedgerService,
  assertSettlesIn,
} from "../b2b-ledger/b2b-ledger.service";
import {
  assertWalletCovers,
  fundingFromCode,
  paymentOptionsCode,
} from "../b2b-ledger/funding.policy";
import { sendMail } from "../../lib/mail";
import type {
  FundingMethod,
  LockedPartner,
} from "../b2b-ledger/ledger.types";
import {
  computeAvailability,
  type AllotmentSeats,
} from "../b2b-inventory/availability";
import type { LockedDeparture } from "../b2b-inventory/b2b-inventory.repository";
import { resolveRate } from "../b2b-pricing/pricing.engine";
import { withFrozenRate } from "../b2b-common/b2b-fx";
import { tryGetUsdRates, type UsdRates } from "../../lib/exchange-rate";
import type {
  PolicyIssue,
  RateResult,
} from "../b2b-pricing/pricing.types";
import {
  travellerIssues,
  requiredDocTypes,
  missingDocTypes,
  type TravellerIssue,
} from "../b2b-traveller/traveller.rules";
import {
  daysUntil,
  derivePaymentStatus,
  penaltyPctFor,
  summariseSettlement,
  type Settlement,
} from "./booking.policy";
import {
  AdminCancelDtoType,
  AmendBookingDtoType,
  ApproveBookingDtoType,
  CancelBookingDtoType,
  InstantBookingDtoType,
  ListBookingsQueryDtoType,
  OnRequestBookingDtoType,
  PayBookingDtoType,
  RejectBookingDtoType,
  RequestChangesDtoType,
  ResubmitBookingDtoType,
  UpdateBookingDtoType,
  ResolveAmendmentDtoType,
  TravellerDto,
  type TravellerDtoType,
} from "./dto";

export type Actor =
  | { kind: "partner"; partnerId: string; userId: string }
  | { kind: "admin"; userId: string };

type TravellerRow = Prisma.TravellerCreateWithoutBookingInput;
interface LockedDeparturePair {
  dep: LockedDeparture;
  allotments: AllotmentSeats[];
}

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
  if (leads.length > 1)
    throw ApiError.badRequest("Only one traveller can be the lead");
  const leadIdx = leads[0] ? list.indexOf(leads[0]) : 0;
  return list.map((t, i) => ({
    fullName: t.fullName,
    gender: t.gender ?? null,
    email: t.email,
    dateOfBirth: t.dateOfBirth ?? null,
    nationality: t.nationality,
    countryCode: t.countryCode,
    mobileNumber: t.mobileNumber ?? null,
    passportNo: t.passportNo ?? null,
    isLead: i === leadIdx,
    passportExpiry: t.passportExpiry ?? null,
    idType: t.idType ?? null,
    emergencyContact: t.emergencyContact ?? null,
    dietary: t.dietary ?? null,
  }));
};

const endDateFor = (
  start: Date,
  duration: Prisma.Decimal,
  durationType: string,
): Date => {
  if (!/day/i.test(durationType)) return start;
  const days = Math.max(Math.ceil(Number(duration.toString())), 1);
  return new Date(start.getTime() + (days - 1) * DAY_MS);
};

/** Booking-blocking policy reasons → HTTP errors (conflicts are 409, rule violations 422). */
const failOnPolicy = (reasons: PolicyIssue[], ignore: string[] = []): void => {
  const r = reasons.find((x) => !ignore.includes(x.code));
  if (r)
    throw new ApiError(
      r.code === "DEPARTURE_NOT_BOOKABLE" || r.code === "CUTOFF_PASSED"
        ? 409
        : 422,
      r.message,
    );
};

/** Hard traveller rules (a passport that expires too soon can't travel); softer problems are surfaced as warnings instead. */
const assertTravellerRules = (
  rows: TravellerRow[],
  endDate: Date,
  packageTitle: string,
): void => {
  rows.forEach((t, i) => {
    const blocker = travellerIssues(
      {
        nationality: t.nationality,
        dateOfBirth: (t.dateOfBirth as Date | null | undefined) ?? null,
        passportNo: t.passportNo ?? null,
        passportExpiry: (t.passportExpiry as Date | null | undefined) ?? null,
        idType: t.idType ?? null,
      },
      { endDate, packageTitle },
    ).find((x) => x.severity === "blocker");
    if (blocker)
      throw new ApiError(
        422,
        `Traveller ${i + 1} (${t.fullName}): ${blocker.message}`,
      );
  });
};

const createdBetween = (dto: { from?: string; to?: string }) =>
  dto.from || dto.to
    ? {
        createdAt: {
          ...(dto.from ? { gte: new Date(`${dto.from}T00:00:00.000Z`) } : {}),
          ...(dto.to ? { lte: new Date(`${dto.to}T23:59:59.999Z`) } : {}),
        },
      }
    : {};

const searchWhere = (q: string): Prisma.BookingWhereInput[] => {
  const conds: Prisma.BookingWhereInput[] = [
    { fullName: { contains: q, mode: "insensitive" } },
    { email: { contains: q, mode: "insensitive" } },
  ];
  const m = /^(?:BA-)?(\d{1,9})$/i.exec(q);
  if (m) conds.push({ bookingNumber: Number(m[1]) });
  return conds;
};

/** Staff filters on custom requests. They have no departure and no tracked payments, so filtering on those matches none. */
export const customBookingFilter = (dto: ListBookingsQueryDtoType): Prisma.CustomBookingWhereInput => {
  const ref = dto.q ? /^CUSTOM-([a-z0-9]{1,6})$/i.exec(dto.q)?.[1] : undefined;
  return {
    ...(dto.status ? { b2bStatus: dto.status } : {}),
    ...(dto.partnerId ? { b2bPartnerId: dto.partnerId } : {}),
    ...(dto.packageId ? { packageId: dto.packageId } : {}),
    ...createdBetween(dto),
    ...(dto.departureId || dto.paymentStatus || dto.due ? { id: { in: [] } } : {}),
    ...(ref
      ? { AND: [{ id: { endsWith: ref.toLowerCase() } }] }
      : dto.q
        ? { travellers: { some: { OR: [{ fullName: { contains: dto.q, mode: "insensitive" } }, { email: { contains: dto.q, mode: "insensitive" } }] } } }
        : {}),
  };
};

/** Invoice state after a booking is charged: paid only when the wallet covered all of it. */
const invoiceSettlement = (net: Dec, charged: Dec) =>
  charged.gte(net)
    ? { invoiceStatus: 1, invoiceNote: `Settled from wallet ${net.toString()}` }
    : {
        invoiceStatus: 0,
        invoiceNote: charged.gt(0)
          ? `Paid from wallet ${charged.toString()}; ${net.minus(charged).toString()} due`
          : `${net.toString()} due`,
      };

/** Custom bookings carry no currency of their own: their agreed amounts are in the agency's settlement currency. */
const customView = <C extends { b2bPartner: { currency: string } | null }>(c: C) => ({
  kind: "CUSTOM" as const,
  ...c,
  currency: c.b2bPartner?.currency ?? BASE_CATALOG_CURRENCY,
});

export class B2BBookingService {
  constructor(
    private repository: B2BFinanceRepository,
    private ledger: B2BLedgerService,
    // Pilgrim document files; removed when an approved amendment replaces the traveller list.
    private travellerFiles: { removeQuietly(keys: string[]): Promise<void> },
  ) {
    // Money coming into the wallet (top-up, refund, adjustment) pays off unpaid bookings first.
    this.ledger.setDuesSettler((tx, partner, actorId) =>
      this.applyWalletToDues(tx, partner, actorId),
    );
  }

  /** Event payloads carry booking facts only — no traveller PII. */
  private eventData(
    b: {
      id: string;
      bookingNumber: number;
      packageId: string | null;
      departureId: string | null;
      startDate: Date;
      numberOfTraveller: number;
      netPayable: Prisma.Decimal | null;
      commissionAmount: Prisma.Decimal | null;
      agentMarkup: Prisma.Decimal | null;
    },
    status: string,
    extra: Prisma.InputJsonObject = {},
  ): Prisma.InputJsonObject {
    return {
      bookingId: b.id,
      reference: bookingRef(b.bookingNumber),
      status,
      packageId: b.packageId,
      departureId: b.departureId,
      startDate: b.startDate.toISOString(),
      travellers: b.numberOfTraveller,
      netPayable: b.netPayable?.toString() ?? null,
      commissionAmount: b.commissionAmount?.toString() ?? null,
      agentMarkup: b.agentMarkup?.toString() ?? null,
      ...extra,
    };
  }

  // ═════════════════════════════ shared building blocks ═════════════════════════════

  /** Locks departures in id order (then each one's allotments) — the global lock order. */
  private async lockDepartures(
    tx: FinanceTx,
    ids: (string | null | undefined)[],
  ): Promise<Map<string, LockedDeparturePair>> {
    const map = new Map<string, LockedDeparturePair>();
    for (const id of [...new Set(ids.filter((x): x is string => !!x))].sort())
      map.set(id, await this.reloadDeparture(tx, id));
    return map;
  }

  /** Re-reads a departure we already hold the lock on (e.g. after seat counters changed in this tx). */
  private async reloadDeparture(
    tx: FinanceTx,
    id: string,
  ): Promise<LockedDeparturePair> {
    const dep = await tx.lockDeparture(id);
    if (!dep) throw new ApiError(404, "Departure not found");
    return { dep, allotments: await tx.lockAllotments(dep.id) };
  }

  private async lockActivePartner(
    tx: FinanceTx,
    partnerId: string,
  ): Promise<LockedPartner> {
    const partner = await tx.lockPartner(partnerId);
    if (!partner) throw new ApiError(404, "Partner not found");
    if (partner.status !== "ACTIVE")
      throw new ApiError(403, "Partner account is not active");
    return partner;
  }

  private async priceFor(
    tx: FinanceTx,
    partner: { id: string; currency: string },
    dep: LockedDeparture,
    pax: number,
    now: Date,
    fx: UsdRates | null,
  ) {
    const [inputs, full] = await Promise.all([
      tx.findPricingInputs(partner.id, dep.packageId),
      tx.findDepartureFull(dep.id),
    ]);
    if (!inputs.pkg || !full)
      throw new ApiError(404, "Package or departure not found");
    const rate = resolveRate({
      pkg: inputs.pkg,
      priceGroups: inputs.priceGroups,
      departure: {
        departureDate: dep.departureDate,
        departureCost: new Dec(full.departureCost.toString()),
        cutoffHours: dep.cutoffHours,
        departureStatus: dep.departureStatus,
      },
      travelDate: dep.departureDate,
      paxCount: pax,
      now,
      settlementCurrency: partner.currency,
      agentUnitPriceUsd: inputs.agentUnitPriceUsd,
      fx,
    });
    return { rate, inputs };
  }

  private bookingData(a: {
    partnerId: string;
    dep: LockedDeparture;
    pkg: { duration: Prisma.Decimal; durationType: string };
    rate: RateResult;
    pax: number;
    travellers: TravellerRow[];
    status: "CONFIRMED" | "PENDING_APPROVAL";
    method: FundingMethod;
    pickupDetails?: string | null;
    createdById?: string | null;
  }): Prisma.BookingUncheckedCreateInput {
    const lead = a.travellers.find((t) => t.isLead) ?? a.travellers[0];
    if (!lead) throw ApiError.badRequest("At least one traveller is required");
    return {
      packageId: a.dep.packageId,
      departureId: a.dep.id,
      startDate: a.dep.departureDate,
      endDate: endDateFor(
        a.dep.departureDate,
        a.pkg.duration,
        a.pkg.durationType,
      ),
      numberOfTraveller: a.pax,
      fullName: lead.fullName,
      email: lead.email,
      dateOfBirth: lead.dateOfBirth as Date | null,
      nationality: lead.nationality,
      countryCode: lead.countryCode,
      mobileNumber: lead.mobileNumber ?? null,
      pickupDetails: a.pickupDetails ?? null,
      paymentOptions: paymentOptionsCode(a.method),
      // B2B prices are NET with no agent markup, so the booking total is what the agency owes.
      totalPrice: a.rate.netPayable,
      payablePercentage: 100,
      channel: "B2B",
      b2bPartnerId: a.partnerId,
      b2bStatus: a.status,
      b2bCreatedById: a.createdById ?? null,
      commissionAmount: ZERO, // legacy column: B2B prices are NET
      netPayable: a.rate.netPayable,
      currency: a.rate.currency,
      exchangeRate: a.rate.exchangeRate,
      // Starts unpaid: the wallet pays what it can in the same transaction (see chargeAvailable), the rest stays due.
      paymentStatus: "UNPAID",
      amountPaid: 0,
      travellers: { create: a.travellers },
    };
  }

  /** Debits the booking's cost from the wallet as BOOKING_DEBIT. */
  private async settle(
    tx: FinanceTx,
    partner: LockedPartner,
    amount: Dec,
    ref: { type: "BOOKING" | "CUSTOM_BOOKING" | "AMENDMENT"; id: string },
    description: string,
    userId: string,
  ): Promise<{ partner: LockedPartner; entryId: string | null }> {
    if (amount.lte(0)) return { partner, entryId: null };
    const r = await this.ledger.post(tx, partner, {
      direction: "DEBIT",
      entryType: "BOOKING_DEBIT",
      amount,
      referenceType: ref.type,
      referenceId: ref.id,
      description,
      createdById: userId,
    });
    return { partner: r.partner, entryId: r.entryId };
  }

  /** Returns money to the agency's wallet. */
  private async refund(
    tx: FinanceTx,
    partner: LockedPartner,
    amount: Dec,
    ref: { type: "BOOKING" | "AMENDMENT"; id: string },
    description: string,
    userId: string,
  ): Promise<{ partner: LockedPartner; wallet: Dec }> {
    if (amount.lte(0)) return { partner, wallet: ZERO };
    const r = await this.ledger.post(tx, partner, {
      direction: "CREDIT",
      entryType: "REFUND_CREDIT",
      amount,
      referenceType: ref.type,
      referenceId: ref.id,
      description,
      createdById: userId,
    });
    return { partner: r.partner, wallet: amount };
  }

  /** Counts `pax` seats on the departure (and allotment, if any) as this booking's. */
  private async takeBookingSeats(
    tx: FinanceTx,
    bookingId: string,
    departureId: string,
    allotmentId: string | null,
    pax: number,
  ): Promise<void> {
    await tx.adjustBookedSeats(departureId, allotmentId, +pax);
    await tx.setBookingSeats(bookingId, pax, allotmentId);
  }

  /** Gives every seat a booking occupies back to inventory. Idempotent: a booking with no seats is a no-op. */
  private async releaseBookingSeats(
    tx: FinanceTx,
    bookingId: string,
  ): Promise<number> {
    const b = await tx.findBookingSeats(bookingId);
    if (!b || !b.departureId || b.seatsTaken <= 0) return 0;
    await tx.adjustBookedSeats(b.departureId, b.seatAllotmentId, -b.seatsTaken);
    await tx.setBookingSeats(bookingId, 0, null);
    return b.seatsTaken;
  }

  // ═════════════════════════════ payments (advance / balance) ═════════════════════════════

  /** Appends one row to the booking's payment history (immutable; a refund is an OUT row). */
  private async recordPayment(
    tx: FinanceTx,
    a: {
      id?: string;
      bookingId: string;
      partnerId: string;
      direction: "IN" | "OUT";
      source: "WALLET" | "MANUAL";
      amount: Dec;
      proofId?: string;
      ledgerEntryId?: string | null;
      note?: string;
      userId?: string;
    },
  ) {
    // A receipt is always in its booking's currency (legacy B2B bookings without one were USD).
    const currency = (await tx.findBookingCurrency(a.bookingId)) ?? "USD";
    return tx.insertBookingPayment({
      ...(a.id ? { id: a.id } : {}),
      bookingId: a.bookingId,
      partnerId: a.partnerId,
      currency,
      receiptNo: await tx.nextReceiptNo(),
      direction: a.direction,
      source: a.source,
      amount: a.amount.toString(),
      proofId: a.proofId ?? null,
      ledgerEntryId: a.ledgerEntryId ?? null,
      note: a.note ?? null,
      createdById: a.userId ?? null,
    });
  }

  /**
   * Charges a booking's cost to the wallet — as much as the balance covers. Whatever the balance can't cover stays
   * due on the booking: the agency pays it later by topping up (see applyWalletToDues) or by a transfer for this booking.
   */
  private async chargeAvailable(
    tx: FinanceTx,
    partner: LockedPartner,
    b: { id: string; partnerId: string },
    amount: Dec,
    ref: { type: "BOOKING" | "AMENDMENT"; id: string },
    description: string,
    userId: string,
    note?: string,
  ): Promise<{ partner: LockedPartner; charged: Dec; entryId: string | null }> {
    const charged = Dec.min(Dec.max(partner.walletBalance, ZERO), amount);
    if (charged.lte(0)) return { partner, charged: ZERO, entryId: null };
    const s = await this.settle(tx, partner, charged, ref, description, userId);
    await this.recordPayment(tx, {
      bookingId: b.id,
      partnerId: b.partnerId,
      direction: "IN",
      source: "WALLET",
      amount: charged,
      ledgerEntryId: s.entryId,
      userId,
      ...(note ? { note } : {}),
    });
    await this.applyIncomingPayment(tx, b.id, charged);
    return { partner: s.partner, charged, entryId: s.entryId };
  }

  /** One wallet payment against a booking: its own ledger reference (the payment row id), so a booking can take several. */
  private async payBookingFromWallet(
    tx: FinanceTx,
    partner: LockedPartner,
    b: { id: string; bookingNumber: number },
    amount: Dec,
    userId: string,
    note?: string,
  ): Promise<LockedPartner> {
    const rowId = randomUUID();
    const r = await this.ledger.post(tx, partner, {
      direction: "DEBIT",
      entryType: "BOOKING_DEBIT",
      amount,
      referenceType: "BOOKING_PAYMENT",
      referenceId: rowId,
      description: `${bookingRef(b.bookingNumber)} payment`,
      createdById: userId,
    });
    await this.recordPayment(tx, {
      id: rowId,
      bookingId: b.id,
      partnerId: partner.id,
      direction: "IN",
      source: "WALLET",
      amount,
      ledgerEntryId: r.entryId,
      userId,
      ...(note ? { note } : {}),
    });
    await this.applyIncomingPayment(tx, b.id, amount);
    return r.partner;
  }

  /**
   * Spends the wallet balance on the agency's unpaid bookings, soonest departure first, until the balance or the dues
   * run out. Runs inside the transaction that put the money in the wallet, with the partner row already locked.
   */
  async applyWalletToDues(
    tx: FinanceTx,
    partner: LockedPartner,
    actorId: string,
  ): Promise<LockedPartner> {
    let p = partner;
    if (p.walletBalance.lte(0)) return p;
    for (const { id } of await tx.findBookingsWithDues(p.id)) {
      if (p.walletBalance.lte(0)) break;
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      if (!b || b.b2bPartnerId !== p.id || !(DUE_STATUSES as readonly string[]).includes(b.b2bStatus ?? "")) continue;
      if ((b.currency ?? BASE_CATALOG_CURRENCY) !== p.currency) continue; // never pay across currencies
      const outstanding = new Dec((b.netPayable ?? ZERO).toString()).minus(new Dec(b.amountPaid.toString()));
      const amount = Dec.min(p.walletBalance, outstanding);
      if (amount.lte(0)) continue;
      p = await this.payBookingFromWallet(tx, p, b, amount, actorId, "Paid from wallet balance");
      await this.audit(
        tx,
        { kind: "system", userId: actorId },
        "booking.payment_recorded",
        "Booking due paid from wallet",
        id,
        { partnerId: p.id, reference: bookingRef(b.bookingNumber), amount: amount.toString() },
      );
    }
    return p;
  }

  /** Money held that did not pass through the ledger (verified transfers) = held − what the ledger shows settled. */
  private withManual(settled: Settlement, held: Dec): Settlement {
    const manual = held.minus(settled.wallet);
    return { ...settled, manual: manual.isNegative() ? ZERO : manual };
  }

  private async recordRefundRow(
    tx: FinanceTx,
    b: { bookingId: string; partnerId: string },
    amount: Dec,
    userId: string,
    note: string,
  ): Promise<void> {
    if (amount.gt(0))
      await this.recordPayment(tx, {
        ...b,
        direction: "OUT",
        source: "WALLET",
        amount,
        userId,
        note,
      });
  }

  /**
   * Adds verified money to a booking and re-derives its payment status. Call inside a transaction that holds the
   * booking lock.
   */
  private async applyIncomingPayment(
    tx: FinanceTx,
    bookingId: string,
    amount: Dec,
  ): Promise<{ reference: string; partnerId: string }> {
    const b = await tx.findBooking(bookingId);
    if (!b || !b.b2bPartnerId || b.netPayable === null)
      throw new ApiError(404, "Booking not found");
    const net = new Dec(b.netPayable.toString());
    const held = new Dec(b.amountPaid.toString()).plus(amount);
    if (held.gt(net))
      throw new ApiError(
        409,
        "This payment is more than the amount still due on the booking",
      );
    const status = derivePaymentStatus(net, held, false);
    await tx.updateBooking(bookingId, {
      amountPaid: held.toString(),
      paymentStatus: status,
    });
    // A booking that was invoiced with money still due is marked paid once the last of it arrives.
    if (status === "PAID" && b.invoice && b.invoice.invoiceStatus !== 1) {
      await tx.upsertInvoice(bookingId, {
        invoiceAmount: net,
        invoicePayType: b.invoice.invoicePayType,
        invoiceStatus: 1,
        invoiceNote: `Paid in full ${net.toString()}`,
        transactionCode: b.invoice.transactionCode,
      });
    }
    return {
      reference: bookingRef(b.bookingNumber),
      partnerId: b.b2bPartnerId,
    };
  }

  /**
   * Applies a finance-verified transfer receipt to a booking. Runs inside the proof-approval transaction (the proof
   * row is already locked); takes the booking lock itself. No wallet movement: the money pays the booking directly.
   */
  async recordVerifiedTransfer(
    tx: FinanceTx,
    a: {
      bookingId: string;
      partnerId: string;
      proofId: string;
      amount: Dec;
      adminId: string;
    },
  ): Promise<{ reference: string }> {
    await tx.lockBooking(a.bookingId);
    const b = await tx.findBooking(a.bookingId);
    if (!b || b.channel !== "B2B" || b.b2bPartnerId !== a.partnerId)
      throw new ApiError(404, "Booking not found");
    if (!(DUE_STATUSES as readonly string[]).includes(b.b2bStatus ?? "")) {
      throw new ApiError(
        409,
        `This booking is ${(b.b2bStatus ?? "closed").toLowerCase().replace(/_/g, " ")} and no longer accepts payments. Reject the receipt, or ask the agent to resubmit it as a wallet top-up.`,
      );
    }
    const outstanding = new Dec((b.netPayable ?? ZERO).toString()).minus(
      new Dec(b.amountPaid.toString()),
    );
    if (a.amount.gt(outstanding))
      throw new ApiError(
        409,
        `Only ${outstanding.toString()} is still due on this booking; approve a smaller received amount.`,
      );
    await this.recordPayment(tx, {
      bookingId: a.bookingId,
      partnerId: a.partnerId,
      direction: "IN",
      source: "MANUAL",
      amount: a.amount,
      proofId: a.proofId,
      userId: a.adminId,
      note: "Verified bank transfer",
    });
    const r = await this.applyIncomingPayment(tx, a.bookingId, a.amount);
    await this.audit(
      tx,
      { kind: "admin", userId: a.adminId },
      "booking.payment_recorded",
      "Transfer verified against booking",
      a.bookingId,
      {
        partnerId: a.partnerId,
        reference: r.reference,
        proofId: a.proofId,
        amount: a.amount.toString(),
      },
    );
    return { reference: r.reference };
  }

  /** Agency pays (part of) a booking from its wallet. */
  async payFromWallet(
    partnerId: string,
    userId: string,
    id: string,
    dto: PayBookingDtoType,
    owner?: string,
  ) {
    const pre = await this.repository.findBooking(id);
    if (!pre || pre.channel !== "B2B" || pre.b2bPartnerId !== partnerId)
      throw new ApiError(404, "Booking not found");
    this.assertVisible(pre, owner);
    await this.repository.withTransaction(async (tx) => {
      const partner = await this.lockActivePartner(tx, partnerId);
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      if (!b || b.b2bPartnerId !== partnerId)
        throw new ApiError(404, "Booking not found");
      if (!(DUE_STATUSES as readonly string[]).includes(b.b2bStatus ?? ""))
        throw new ApiError(409, "This booking does not accept payments");
      assertSettlesIn(partner, b.currency, "This booking");
      const outstanding = new Dec((b.netPayable ?? ZERO).toString()).minus(
        new Dec(b.amountPaid.toString()),
      );
      if (outstanding.lte(0))
        throw new ApiError(409, "This booking is already fully paid");
      if (dto.amount.gt(outstanding))
        throw new ApiError(
          409,
          `Only ${outstanding.toString()} is still due on this booking`,
        );

      assertWalletCovers(partner, dto.amount);
      await this.payBookingFromWallet(tx, partner, b, dto.amount, userId);
      await this.audit(
        tx,
        { kind: "partner", partnerId, userId },
        "booking.payment_recorded",
        "Booking payment from wallet",
        id,
        {
          partnerId,
          reference: bookingRef(b.bookingNumber),
          amount: dto.amount.toString(),
        },
      );
    });
    return this.getPartnerBooking(partnerId, id);
  }

  private audit(
    tx: FinanceTx,
    actor: Actor | { kind: "system"; userId: string },
    action: B2BAuditAction,
    title: string,
    bookingId: string,
    data: Prisma.InputJsonValue,
  ) {
    return tx.audit(
      buildAuditEntry({
        actorType:
          actor.kind === "admin"
            ? "admin"
            : actor.kind === "partner"
              ? "user"
              : "system",
        actorId: actor.userId,
        action,
        title,
        category: "b2b_booking",
        categoryId: bookingId,
        data,
      }),
    );
  }

  // ═════════════════════════════ instant booking ═════════════════════════════

  async createInstant(
    partnerId: string,
    userId: string,
    dto: InstantBookingDtoType,
  ) {
    const departureId = dto.departureId;
    // Rates are fetched before the transaction: no network call while rows are locked.
    const fx = await tryGetUsdRates();
    const bookingId = await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      const locks = await this.lockDepartures(tx, [departureId]);
      const { dep, allotments } = locks.get(departureId) as LockedDeparturePair;
      const partner = await this.lockActivePartner(tx, partnerId);

      const pax = dto.paxCount;
      if (dto.travellers.length !== pax)
        throw ApiError.badRequest(
          `Provide details for exactly ${pax} traveller(s)`,
        );

      // Price is always computed here, never taken from the client.
      const { rate, inputs } = await this.priceFor(
        tx,
        partner,
        dep,
        pax,
        now,
        fx,
      );
      failOnPolicy(rate.reasons);
      assertSettlesIn(partner, rate.currency, "This price");
      const pkgInfo = inputs.pkg as NonNullable<typeof inputs.pkg>;
      assertTravellerRules(
        toTravellerRows(dto.travellers),
        endDateFor(dep.departureDate, pkgInfo.duration, pkgInfo.durationType),
        pkgInfo.title,
      );

      const avail = computeAvailability(dep, allotments, partnerId, now);
      if (avail.available !== null && avail.available < pax)
        throw new ApiError(
          409,
          `Only ${avail.available} seat(s) available on this departure`,
        );

      const booking = await tx.createBooking(
        this.bookingData({
          partnerId,
          dep,
          pkg: inputs.pkg as NonNullable<typeof inputs.pkg>,
          rate,
          pax,
          travellers: toTravellerRows(dto.travellers),
          status: "CONFIRMED",
          method: dto.fundingMethod,
          pickupDetails: dto.pickupDetails,
          createdById: userId,
        }),
      );

      await this.takeBookingSeats(tx, booking.id, dep.id, avail.allotmentId, pax);

      // A short balance never blocks the booking: the wallet pays what it can and the rest stays due.
      const s = await this.chargeAvailable(
        tx,
        partner,
        { id: booking.id, partnerId },
        rate.netPayable,
        { type: "BOOKING", id: booking.id },
        `${bookingRef(booking.bookingNumber)} booking`,
        userId,
      );
      await tx.upsertInvoice(booking.id, {
        invoiceAmount: rate.netPayable,
        invoicePayType: paymentOptionsCode(dto.fundingMethod),
        ...invoiceSettlement(rate.netPayable, s.charged),
        transactionCode: `B2B-${s.entryId ?? booking.id}`,
      });
      await this.audit(
        tx,
        { kind: "partner", partnerId, userId },
        "booking.instant_confirmed",
        "B2B booking confirmed",
        booking.id,
        {
          partnerId,
          reference: bookingRef(booking.bookingNumber),
          departureId: dep.id,
          pax,
          netPayable: rate.netPayable.toString(),
          wallet: s.charged.toString(),
          due: rate.netPayable.minus(s.charged).toString(),
          ledgerEntryId: s.entryId,
        },
      );
      return booking.id;
    });
    return this.getPartnerBooking(partnerId, bookingId);
  }

  // ═════════════════════════════ on-request / custom ═════════════════════════════

  async createOnRequest(
    partnerId: string,
    userId: string,
    dto: OnRequestBookingDtoType,
  ) {
    return dto.kind === "DEPARTURE"
      ? this.onRequestDeparture(partnerId, userId, dto)
      : this.onRequestCustom(partnerId, userId, dto);
  }

  private async onRequestDeparture(
    partnerId: string,
    userId: string,
    dto: Extract<OnRequestBookingDtoType, { kind: "DEPARTURE" }>,
  ) {
    if (dto.travellers.length !== dto.paxCount)
      throw ApiError.badRequest(
        `Provide details for exactly ${dto.paxCount} traveller(s)`,
      );

    const fx = await tryGetUsdRates();
    const bookingId = await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      const { dep } = (
        await this.lockDepartures(tx, [dto.departureId])
      ).get(dto.departureId) as LockedDeparturePair;
      const partner = await this.lockActivePartner(tx, partnerId);

      const { rate, inputs } = await this.priceFor(
        tx,
        partner,
        dep,
        dto.paxCount,
        now,
        fx,
      );
      // On-request may be tailored, so only hard departure rules block it (cut-off still applies).
      failOnPolicy(rate.reasons);
      assertSettlesIn(partner, rate.currency, "This price");
      const reqPkg = inputs.pkg as NonNullable<typeof inputs.pkg>;
      assertTravellerRules(
        toTravellerRows(dto.travellers),
        endDateFor(dep.departureDate, reqPkg.duration, reqPkg.durationType),
        reqPkg.title,
      );

      const booking = await tx.createBooking(
        this.bookingData({
          partnerId,
          dep,
          pkg: inputs.pkg as NonNullable<typeof inputs.pkg>,
          rate,
          pax: dto.paxCount,
          travellers: toTravellerRows(dto.travellers),
          status: "PENDING_APPROVAL",
          createdById: userId,
          method: dto.fundingMethod,
          pickupDetails:
            [
              dto.pickupDetails,
              dto.specialRequirement && `Request: ${dto.specialRequirement}`,
            ]
              .filter(Boolean)
              .join(" | ") || null,
        }),
      );

      // No seats are taken and no funds touched while ops review: both happen on approval.
      await this.audit(
        tx,
        { kind: "partner", partnerId, userId },
        "booking.on_request_submitted",
        "On-request booking submitted",
        booking.id,
        {
          partnerId,
          reference: bookingRef(booking.bookingNumber),
          departureId: dep.id,
          pax: dto.paxCount,
          netPayable: rate.netPayable.toString(),
        },
      );
      return booking.id;
    });
    return this.getPartnerBooking(partnerId, bookingId);
  }

  private async onRequestCustom(
    partnerId: string,
    userId: string,
    dto: Extract<OnRequestBookingDtoType, { kind: "CUSTOM" }>,
  ) {
    if (dto.fundingMethod === "TRANSFER")
      throw ApiError.badRequest(
        "Custom requests are settled from the wallet when approved",
      );
    const id = await this.repository.withTransaction(async (tx) => {
      await this.lockActivePartner(tx, partnerId);
      const inputs = await tx.findPricingInputs(partnerId, dto.packageId);
      if (!inputs.pkg) throw new ApiError(404, "Package not found");
      const custom = await tx.createCustomBooking({
        packageId: dto.packageId,
        startDate: dto.startDate,
        endDate: endDateFor(dto.startDate, inputs.pkg.duration, inputs.pkg.durationType),
        numberOfTraveller: dto.travellers.length,
        specialRequirement: dto.specialRequirement ?? null,
        channel: "B2B",
        b2bPartnerId: partnerId,
        b2bStatus: "PENDING_APPROVAL",
        b2bCreatedById: userId,
        fundingMethod: paymentOptionsCode(dto.fundingMethod),
        travellers: {
          create: toTravellerRows(dto.travellers).map((t) => ({
            fullName: t.fullName, gender: t.gender ?? 'N/A', email: t.email, dateOfBirth: t.dateOfBirth, nationality: t.nationality,
            countryCode: t.countryCode, mobileNumber: t.mobileNumber, passportNo: t.passportNo, isLead: t.isLead,
            passportExpiry: t.passportExpiry, idType: t.idType, emergencyContact: t.emergencyContact, dietary: t.dietary,
          })),
        },
      });
      await this.audit(
        tx,
        { kind: "partner", partnerId, userId },
        "booking.on_request_submitted",
        "Custom booking submitted",
        custom.id,
        {
          partnerId,
          kind: "CUSTOM",
          packageId: dto.packageId,
          pax: dto.travellers.length,
        },
      );
      return custom.id;
    });
    return this.getPartnerBooking(partnerId, id);
  }

  // ═════════════════════════════ approve / reject (admin) ═════════════════════════════

  async approve(adminId: string, id: string, dto: ApproveBookingDtoType) {
    const pre = await this.repository.findBooking(id);
    if (pre) await this.approveBooking(adminId, pre, dto);
    else await this.approveCustom(adminId, id, dto);
    return this.getAdminBooking(id);
  }

  private async approveBooking(
    adminId: string,
    pre: NonNullable<Awaited<ReturnType<B2BFinanceRepository["findBooking"]>>>,
    dto: ApproveBookingDtoType,
  ) {
    if (pre.channel !== "B2B" || !pre.b2bPartnerId || !pre.departureId)
      throw new ApiError(409, "Not a B2B departure booking");
    const partnerId = pre.b2bPartnerId;
    const departureId = pre.departureId;
    return this.repository.withTransaction(async (tx) => {
      const now = new Date();
      const { dep, allotments } = (
        await this.lockDepartures(tx, [departureId])
      ).get(departureId) as LockedDeparturePair;
      const partner = await this.lockActivePartner(tx, partnerId);
      await tx.lockBooking(pre.id);
      const booking = await tx.findBooking(pre.id);
      if (!booking || booking.b2bStatus !== "PENDING_APPROVAL")
        throw new ApiError(409, "Booking is not awaiting approval");
      assertSettlesIn(partner, booking.currency, "This booking");
      const pax = booking.numberOfTraveller;
      const net = new Dec((booking.netPayable ?? ZERO).toString());

      // Seats are taken now, at approval (or the approval fails cleanly).
      const avail = computeAvailability(dep, allotments, partnerId, now);
      if (avail.available !== null && avail.available < pax)
        throw new ApiError(
          409,
          `No seats left: only ${avail.available} available`,
        );
      await this.takeBookingSeats(tx, booking.id, dep.id, avail.allotmentId, pax);

      const method =
        dto.fundingMethod ?? fundingFromCode(booking.paymentOptions);
      const s = await this.chargeAvailable(
        tx,
        partner,
        { id: booking.id, partnerId },
        net,
        { type: "BOOKING", id: booking.id },
        `${bookingRef(booking.bookingNumber)} approved`,
        adminId,
      );
      const settlement = invoiceSettlement(net, s.charged);
      await tx.upsertInvoice(booking.id, {
        invoiceAmount: net,
        invoicePayType: paymentOptionsCode(method),
        ...settlement,
        invoiceNote: `Approved. ${settlement.invoiceNote}`,
        transactionCode: `B2B-${s.entryId ?? booking.id}`,
      });
      const confirmed = await tx.updateBooking(booking.id, {
        b2bStatus: "CONFIRMED",
        paymentOptions: paymentOptionsCode(method),
        b2bStatusReason: dto.note ?? null,
      });
      // An approved on-request booking is both "approved" (ops decision) and "confirmed" (final state).
      await this.audit(
        tx,
        { kind: "admin", userId: adminId },
        "booking.approved",
        "On-request booking approved",
        booking.id,
        {
          partnerId,
          reference: bookingRef(booking.bookingNumber),
          netPayable: net.toString(),
          wallet: s.charged.toString(),
          due: net.minus(s.charged).toString(),
          ledgerEntryId: s.entryId,
        },
      );
    });
  }

  private async approveCustom(
    adminId: string,
    id: string,
    dto: ApproveBookingDtoType,
  ) {
    const pre = await this.repository.findCustomBooking(id);
    if (!pre || pre.channel !== "B2B" || !pre.b2bPartnerId)
      throw new ApiError(404, "Booking not found");
    if (!dto.netPayable)
      throw ApiError.badRequest(
        "netPayable (the agreed net amount) is required to approve a custom booking",
      );
    const partnerId = pre.b2bPartnerId;
    const net = dto.netPayable;
    return this.repository.withTransaction(async (tx) => {
      const partner = await this.lockActivePartner(tx, partnerId);
      await tx.lockCustomBooking(id);
      const custom = await tx.findCustomBooking(id);
      if (!custom || custom.b2bStatus !== "PENDING_APPROVAL")
        throw new ApiError(409, "Custom booking is not awaiting approval");
      const method = dto.fundingMethod ?? fundingFromCode(custom.fundingMethod);
      if (method === "TRANSFER")
        throw ApiError.badRequest(
          "Custom bookings are settled from the wallet",
        );
      assertWalletCovers(partner, net);
      const s = await this.settle(
        tx,
        partner,
        net,
        { type: "CUSTOM_BOOKING", id },
        "Custom booking approved",
        adminId,
      );
      await tx.updateCustomBooking(id, {
        b2bStatus: "CONFIRMED",
        netPayable: net,
        fundingMethod: paymentOptionsCode(method),
        b2bStatusReason: dto.note ?? null,
      });
      const evt: Prisma.InputJsonObject = {
        customBookingId: id,
        kind: "CUSTOM",
        status: "CONFIRMED",
        netPayable: net.toString(),
        travellers: custom.numberOfTraveller,
      };
      await this.audit(
        tx,
        { kind: "admin", userId: adminId },
        "booking.approved",
        "Custom booking approved",
        id,
        {
          partnerId,
          kind: "CUSTOM",
          netPayable: net.toString(),
          wallet: net.toString(),
          ledgerEntryId: s.entryId,
        },
      );
    });
  }

  /** Staff ask the agency to fix something before they will approve. The note is shown to the agency; seats stay as they are. */
  async requestChanges(
    adminId: string,
    id: string,
    dto: RequestChangesDtoType,
  ) {
    const pre = await this.repository.findBooking(id);
    if (!pre || pre.channel !== "B2B" || !pre.b2bPartnerId)
      throw new ApiError(404, "Booking not found");
    const partnerId = pre.b2bPartnerId;
    await this.repository.withTransaction(async (tx) => {
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      if (!b || b.b2bStatus !== "PENDING_APPROVAL")
        throw new ApiError(
          409,
          "Changes can only be requested on a booking awaiting approval",
        );
      const updated = await tx.updateBooking(id, {
        b2bStatus: "CHANGES_REQUESTED",
        b2bStatusReason: dto.message,
      });
      await this.audit(
        tx,
        { kind: "admin", userId: adminId },
        "booking.changes_requested",
        "Changes requested on booking",
        id,
        {
          partnerId,
          reference: bookingRef(b.bookingNumber),
          message: dto.message,
        },
      );
    });
    await this.notifyPartner(
      partnerId,
      `Changes needed on ${bookingRef(pre.bookingNumber)}`,
      `<p>We reviewed booking <strong>${bookingRef(pre.bookingNumber)}</strong> and need a change before we can approve it:</p><blockquote>${dto.message.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c] as string)}</blockquote><p>Update the booking in the partner portal and resubmit it.</p>`,
    );
    return this.getAdminBooking(id);
  }

  /** Pickup / extra requirements can be edited while the booking is still open; everything priced goes through an amendment. */
  async updateDetails(
    partnerId: string,
    userId: string,
    id: string,
    dto: UpdateBookingDtoType,
    owner?: string,
  ) {
    const pre = await this.repository.findBooking(id);
    if (!pre || pre.channel !== "B2B" || pre.b2bPartnerId !== partnerId)
      throw new ApiError(404, "Booking not found");
    this.assertVisible(pre, owner);
    if (
      ![
        "PENDING_APPROVAL",
        "CHANGES_REQUESTED",
        "CONFIRMED",
        "AMENDMENT_REQUESTED",
      ].includes(pre.b2bStatus ?? "")
    )
      throw new ApiError(
        409,
        "This booking is closed and can no longer be edited",
      );
    await this.repository.withTransaction(async (tx) => {
      await tx.lockBooking(id);
      await tx.updateBooking(id, { pickupDetails: dto.pickupDetails || null });
      await this.audit(
        tx,
        { kind: "partner", partnerId, userId },
        "booking.updated",
        "Booking details updated",
        id,
        {
          partnerId,
          reference: bookingRef(pre.bookingNumber),
          fields: ["pickupDetails"],
        },
      );
    });
    return this.getPartnerBooking(partnerId, id);
  }

  /** The agency has made the changes: back into the approval queue, with a fresh response clock. */
  async resubmit(
    partnerId: string,
    userId: string,
    id: string,
    dto: ResubmitBookingDtoType,
    owner?: string,
  ) {
    const pre = await this.repository.findBooking(id);
    if (!pre || pre.channel !== "B2B" || pre.b2bPartnerId !== partnerId)
      throw new ApiError(404, "Booking not found");
    this.assertVisible(pre, owner);
    await this.repository.withTransaction(async (tx) => {
      await this.lockActivePartner(tx, partnerId);
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      if (!b || b.b2bStatus !== "CHANGES_REQUESTED")
        throw new ApiError(409, "This booking is not waiting for changes");
      await tx.updateBooking(id, {
        b2bStatus: "PENDING_APPROVAL",
        b2bStatusReason: dto.message ? `Agency: ${dto.message}` : null,
      });
      await this.audit(
        tx,
        { kind: "partner", partnerId, userId },
        "booking.resubmitted",
        "Booking resubmitted after changes",
        id,
        {
          partnerId,
          reference: bookingRef(b.bookingNumber),
          message: dto.message ?? null,
        },
      );
    });
    return this.getPartnerBooking(partnerId, id);
  }

  async reject(adminId: string, id: string, dto: RejectBookingDtoType) {
    const pre = await this.repository.findBooking(id);
    await this.repository.withTransaction(async (tx) => {
      if (pre) {
        if (pre.channel !== "B2B") throw new ApiError(409, "Not a B2B booking");
        await this.lockDepartures(tx, [pre.departureId]);
        await tx.lockBooking(id);
        const b = await tx.findBooking(id);
        if (
          !b ||
          !["PENDING_APPROVAL", "CHANGES_REQUESTED"].includes(b.b2bStatus ?? "")
        )
          throw new ApiError(409, "Booking is not awaiting approval");
        await this.releaseBookingSeats(tx, id);
        const rejected = await tx.updateBooking(id, {
          b2bStatus: "CANCELLED",
          b2bStatusReason: dto.reason,
        });
        await this.audit(
          tx,
          { kind: "admin", userId: adminId },
          "booking.rejected",
          "On-request booking rejected",
          id,
          { partnerId: pre.b2bPartnerId, reason: dto.reason },
        );
        return;
      }
      await tx.lockCustomBooking(id);
      const c = await tx.findCustomBooking(id);
      if (!c || c.channel !== "B2B")
        throw new ApiError(404, "Booking not found");
      if (c.b2bStatus !== "PENDING_APPROVAL")
        throw new ApiError(409, "Custom booking is not awaiting approval");
      await tx.updateCustomBooking(id, {
        b2bStatus: "CANCELLED",
        b2bStatusReason: dto.reason,
      });
      await this.audit(
        tx,
        { kind: "admin", userId: adminId },
        "booking.rejected",
        "Custom booking rejected",
        id,
        { partnerId: c.b2bPartnerId, kind: "CUSTOM", reason: dto.reason },
      );
    });
    return this.getAdminBooking(id);
  }

  // ═════════════════════════════ cancellation ═════════════════════════════

  async cancel(
    actor: Actor,
    id: string,
    dto: CancelBookingDtoType | AdminCancelDtoType,
  ) {
    const pre = await this.repository.findBooking(id);
    if (!pre) return this.cancelCustom(actor, id, dto.reason);
    if (pre.channel !== "B2B" || !pre.b2bPartnerId)
      throw new ApiError(404, "Booking not found");
    if (actor.kind === "partner" && pre.b2bPartnerId !== actor.partnerId)
      throw new ApiError(404, "Booking not found"); // tenant isolation
    if (actor.kind === "partner") this.assertVisible(pre, undefined);
    const partnerId = pre.b2bPartnerId;
    const override =
      "penaltyAmount" in dto && actor.kind === "admin"
        ? dto.penaltyAmount
        : undefined;

    const out = await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      await this.lockDepartures(tx, [pre.departureId]);
      const partner = await tx.lockPartner(partnerId);
      if (!partner) throw new ApiError(404, "Partner not found");
      if (actor.kind === "partner" && partner.status !== "ACTIVE")
        throw new ApiError(403, "Partner account is not active");
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      if (!b) throw new ApiError(404, "Booking not found");
      if (b.b2bStatus === "CANCELLED")
        throw new ApiError(409, "Booking is already cancelled");

      const reason = dto.reason ?? "Cancelled";
      let refundInfo = {
        base: ZERO,
        penalty: ZERO,
        refund: ZERO,
        wallet: ZERO,
        penaltyPct: 0,
      };

      let moneyUpdate: Prisma.BookingUncheckedUpdateInput = {};
      let latest: LockedPartner = partner;
      const held = new Dec(b.amountPaid.toString());
      if (b.b2bStatus === "PENDING_APPROVAL" || held.lte(0)) {
        await this.releaseBookingSeats(tx, id); // nothing was charged yet
        moneyUpdate = { paymentStatus: "UNPAID" };
      } else {
        const days = daysUntil(b.startDate, now);
        if (actor.kind === "partner" && days < 0)
          throw new ApiError(
            409,
            "The departure date has passed; contact support to cancel",
          );
        const base = held;
        const pct = penaltyPctFor(days);
        const penalty = override
          ? override
          : round2(base.times(pct).dividedBy(100));
        if (penalty.gt(base))
          throw ApiError.badRequest("Penalty cannot exceed the amount paid");
        const refundAmt = base.minus(penalty);
        const r = await this.refund(
          tx,
          partner,
          refundAmt,
          { type: "BOOKING", id },
          `${bookingRef(b.bookingNumber)} cancelled`,
          actor.userId,
        );
        latest = r.partner;
        refundInfo = {
          base,
          penalty,
          refund: refundAmt,
          wallet: r.wallet,
          penaltyPct: override ? -1 : pct,
        };
        await this.recordRefundRow(
          tx,
          { bookingId: id, partnerId },
          r.wallet,
          actor.userId,
          "Cancellation refund",
        );
        // What the agency keeps paying for (the penalty) stays on the booking; a refund of everything leaves nothing held.
        moneyUpdate = refundAmt.gt(0)
          ? {
              amountPaid: penalty.toString(),
              paymentStatus: derivePaymentStatus(
                new Dec((b.netPayable ?? ZERO).toString()),
                penalty,
                true,
              ),
            }
          : {};
        await this.releaseBookingSeats(tx, id);
        if (b.invoice) {
          await tx.upsertInvoice(id, {
            invoiceAmount: penalty,
            invoicePayType: b.invoice.invoicePayType,
            invoiceStatus: b.invoice.invoiceStatus,
            transactionCode: b.invoice.transactionCode,
            invoiceNote: `Cancelled. Refunded ${refundAmt.toString()}, retained ${penalty.toString()}`,
          });
        }
      }
      // A pending amendment is moot once the booking is cancelled.
      const pendingAmendment = await tx.findPendingAmendment(id);
      if (pendingAmendment)
        await tx.resolveAmendment(pendingAmendment.id, {
          status: "REJECTED",
          resolutionNote: "Booking cancelled",
          resolvedAt: now,
          resolvedById: actor.userId,
        });

      const cancelled = await tx.updateBooking(id, {
        b2bStatus: "CANCELLED",
        b2bStatusReason: reason,
        ...moneyUpdate,
      });
      // The refund lands in the wallet: let it pay off other bookings still owing (this one is cancelled now).
      await this.applyWalletToDues(tx, latest, actor.userId);
      await this.audit(
        tx,
        actor,
        "booking.cancelled",
        "B2B booking cancelled",
        id,
        {
          partnerId,
          reference: bookingRef(b.bookingNumber),
          reason,
          paid: refundInfo.base.toString(),
          penalty: refundInfo.penalty.toString(),
          refund: refundInfo.refund.toString(),
          refundToWallet: refundInfo.wallet.toString(),
        },
      );
      return { refundInfo };
    });
    const view =
      actor.kind === "partner"
        ? await this.getPartnerBooking(actor.partnerId, id)
        : await this.getAdminBooking(id);
    return {
      ...view,
      cancellation: {
        amountPaid: out.refundInfo.base,
        penalty: out.refundInfo.penalty,
        refund: out.refundInfo.refund,
        refundedToWallet: out.refundInfo.wallet,
        penaltyPct:
          out.refundInfo.penaltyPct >= 0 ? out.refundInfo.penaltyPct : null,
      },
    };
  }

  private async cancelCustom(actor: Actor, id: string, reason?: string) {
    const pre = await this.repository.findCustomBooking(id);
    if (!pre || pre.channel !== "B2B" || !pre.b2bPartnerId)
      throw new ApiError(404, "Booking not found");
    if (actor.kind === "partner" && pre.b2bPartnerId !== actor.partnerId)
      throw new ApiError(404, "Booking not found");
    if (actor.kind === "partner") this.assertVisible(pre, undefined);
    await this.repository.withTransaction(async (tx) => {
      await tx.lockCustomBooking(id);
      const c = await tx.findCustomBooking(id);
      if (!c || c.b2bStatus !== "PENDING_APPROVAL")
        throw new ApiError(
          409,
          "Only a custom booking awaiting approval can be cancelled here; contact support",
        );
      await tx.updateCustomBooking(id, {
        b2bStatus: "CANCELLED",
        b2bStatusReason: reason ?? "Cancelled",
      });
      await this.audit(
        tx,
        actor,
        "booking.cancelled",
        "Custom booking cancelled",
        id,
        { partnerId: c.b2bPartnerId, kind: "CUSTOM", reason: reason ?? null },
      );
    });
    return actor.kind === "partner"
      ? this.getPartnerBooking(actor.partnerId, id)
      : this.getAdminBooking(id);
  }

  // ═════════════════════════════ amendments ═════════════════════════════

  async requestAmendment(
    partnerId: string,
    userId: string,
    id: string,
    dto: AmendBookingDtoType,
    owner?: string,
  ) {
    const pre = await this.repository.findBooking(id);
    if (!pre || pre.channel !== "B2B" || pre.b2bPartnerId !== partnerId)
      throw new ApiError(404, "Booking not found");
    this.assertVisible(pre, owner);

    await this.repository.withTransaction(async (tx) => {
      await this.lockActivePartner(tx, partnerId);
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      if (!b || b.b2bStatus !== "CONFIRMED")
        throw new ApiError(
          409,
          "Only a confirmed booking can be amended (and not while another amendment is pending)",
        );
      if (await tx.findPendingAmendment(id))
        throw new ApiError(409, "An amendment is already pending");

      const newPax = dto.changes.paxCount ?? b.numberOfTraveller;
      if (dto.changes.travellers && dto.changes.travellers.length !== newPax)
        throw ApiError.badRequest(
          `Provide details for exactly ${newPax} traveller(s)`,
        );
      if (
        dto.changes.paxCount !== undefined &&
        dto.changes.paxCount !== b.numberOfTraveller &&
        !dto.changes.travellers &&
        b.travellers.length !== newPax
      ) {
        throw ApiError.badRequest(
          "When changing the number of travellers, send the full updated traveller list",
        );
      }
      if (dto.changes.departureId) {
        const target = await tx.findDepartureFull(dto.changes.departureId);
        if (!target || target.packageId !== b.packageId)
          throw new ApiError(
            404,
            "Target departure not found for this package",
          );
      }
      const payload: Prisma.InputJsonValue = {
        ...(dto.changes.paxCount !== undefined
          ? { paxCount: dto.changes.paxCount }
          : {}),
        ...(dto.changes.departureId
          ? { departureId: dto.changes.departureId }
          : {}),
        ...(dto.changes.travellers
          ? {
              travellers: dto.changes.travellers.map((t) => ({
                ...t,
                dateOfBirth: t.dateOfBirth
                  ? t.dateOfBirth.toISOString()
                  : undefined,
              })),
            }
          : {}),
      };
      const amendment = await tx.createAmendment({
        bookingId: id,
        reason: dto.reason,
        payload,
        requestedById: userId,
      });
      await tx.updateBooking(id, { b2bStatus: "AMENDMENT_REQUESTED" });
      await this.audit(
        tx,
        { kind: "partner", partnerId, userId },
        "booking.amendment_requested",
        "Amendment requested",
        id,
        {
          partnerId,
          amendmentId: amendment.id,
          reason: dto.reason,
          changes: Object.keys(dto.changes),
        },
      );
    });
    return this.getPartnerBooking(partnerId, id);
  }

  async resolveAmendment(
    adminId: string,
    id: string,
    dto: ResolveAmendmentDtoType,
  ) {
    const pre = await this.repository.findBooking(id);
    if (!pre || pre.channel !== "B2B" || !pre.b2bPartnerId || !pre.departureId)
      throw new ApiError(404, "Booking not found");
    const partnerId = pre.b2bPartnerId;
    const pending = pre.amendments.find((a) => a.status === "PENDING");
    if (!pending)
      throw new ApiError(409, "No pending amendment on this booking");
    const payload = AmendmentPayload.parse(pending.payload);
    const newDepartureId = payload.departureId ?? pre.departureId;
    const liveFx = await tryGetUsdRates();

    const out = await this.repository.withTransaction(async (tx) => {
      const now = new Date();
      const locks = await this.lockDepartures(tx, [
        pre.departureId,
        newDepartureId,
      ]);
      const partner = await tx.lockPartner(partnerId);
      if (!partner) throw new ApiError(404, "Partner not found");
      await tx.lockBooking(id);
      const b = await tx.findBooking(id);
      const amendment = b?.amendments.find((a) => a.id === pending.id);
      if (
        !b ||
        b.b2bStatus !== "AMENDMENT_REQUESTED" ||
        amendment?.status !== "PENDING"
      )
        throw new ApiError(409, "Amendment is no longer pending");

      if (dto.action === "REJECT") {
        await tx.resolveAmendment(pending.id, {
          status: "REJECTED",
          resolutionNote: dto.note ?? null,
          resolvedAt: now,
          resolvedById: adminId,
        });
        await tx.updateBooking(id, { b2bStatus: "CONFIRMED" });
        await this.audit(
          tx,
          { kind: "admin", userId: adminId },
          "booking.amendment_resolved",
          "Amendment rejected",
          id,
          {
            partnerId,
            amendmentId: pending.id,
            outcome: "REJECTED",
            note: dto.note ?? null,
          },
        );
        return {
          delta: ZERO,
          orphanFiles: [] as string[],
        };
      }

      assertSettlesIn(partner, b.currency, "This booking");
      const oldNet = new Dec((b.netPayable ?? ZERO).toString());
      const newPax = payload.paxCount ?? b.numberOfTraveller;
      const seatsChange =
        newPax !== b.numberOfTraveller || newDepartureId !== b.departureId;

      let depPair = locks.get(newDepartureId) as LockedDeparturePair;
      let allotmentId: string | null = null;
      if (seatsChange) {
        // Release then re-take inside this transaction: if the new seats aren't available the whole amendment rolls back.
        await this.releaseBookingSeats(tx, id);
        depPair = await this.reloadDeparture(tx, newDepartureId);
        const avail = computeAvailability(
          depPair.dep,
          depPair.allotments,
          partnerId,
          now,
        );
        if (avail.available !== null && avail.available < newPax)
          throw new ApiError(
            409,
            `Cannot amend: only ${avail.available} seat(s) available on the target departure`,
          );
        allotmentId = avail.allotmentId;
      }

      // Bookings made before markup was removed keep the markup their client was quoted on top of the net price.
      const legacyMarkup = new Dec((b.agentMarkup ?? ZERO).toString());
      const { rate, inputs } = await this.priceFor(
        tx,
        partner,
        depPair.dep,
        newPax,
        now,
        // Keep the rate the booking was made at, so an amendment never absorbs exchange-rate movement.
        withFrozenRate(liveFx, b.currency, b.exchangeRate),
      );
      failOnPolicy(rate.reasons, ["CUTOFF_PASSED"]); // ops approval may override the booking cut-off
      assertSettlesIn(partner, rate.currency, "The new price");
      const newNet = rate.netPayable;
      const delta = round2(newNet.minus(oldNet));

      // A price rise is charged to the wallet as far as the balance covers; the rest stays due. A price drop refunds
      // whatever is now held above the new price.
      const held = new Dec(b.amountPaid.toString());
      let newHeld = held;
      let latest = partner;
      if (delta.gt(0)) {
        const charge = Dec.min(Dec.max(partner.walletBalance, ZERO), delta);
        if (charge.gt(0)) {
          const s = await this.settle(
            tx,
            partner,
            charge,
            { type: "AMENDMENT", id: pending.id },
            `${bookingRef(b.bookingNumber)} amendment`,
            adminId,
          );
          latest = s.partner;
          newHeld = held.plus(charge);
          await this.recordPayment(tx, {
            bookingId: id,
            partnerId,
            direction: "IN",
            source: "WALLET",
            amount: charge,
            ledgerEntryId: s.entryId,
            userId: adminId,
            note: "Amendment",
          });
        }
      } else if (delta.lt(0)) {
        const refundable = Dec.max(ZERO, held.minus(newNet));
        if (refundable.gt(0)) {
          const r = await this.refund(
            tx,
            partner,
            refundable,
            { type: "AMENDMENT", id: pending.id },
            `${bookingRef(b.bookingNumber)} amendment`,
            adminId,
          );
          latest = r.partner;
          newHeld = held.minus(refundable);
          await this.recordRefundRow(
            tx,
            { bookingId: id, partnerId },
            r.wallet,
            adminId,
            "Amendment refund",
          );
        }
      }

      if (seatsChange) {
        await this.takeBookingSeats(tx, id, newDepartureId, allotmentId, newPax);
      }
      let orphanFiles: string[] = [];
      if (payload.travellers) {
        const rows = toTravellerRows(payload.travellers);
        assertTravellerRules(
          rows,
          endDateFor(
            depPair.dep.departureDate,
            (inputs.pkg as NonNullable<typeof inputs.pkg>).duration,
            (inputs.pkg as NonNullable<typeof inputs.pkg>).durationType,
          ),
          (inputs.pkg as NonNullable<typeof inputs.pkg>).title,
        );
        orphanFiles = await tx.findTravellerDocKeys(id); // uploaded documents belong to the old traveller rows
        await tx.replaceTravellers(id, rows);
      }

      const pkg = inputs.pkg as NonNullable<typeof inputs.pkg>;
      await tx.updateBooking(id, {
        b2bStatus: "CONFIRMED",
        numberOfTraveller: newPax,
        departureId: newDepartureId,
        startDate: depPair.dep.departureDate,
        endDate: endDateFor(
          depPair.dep.departureDate,
          pkg.duration,
          pkg.durationType,
        ),
        totalPrice: rate.netPayable.plus(legacyMarkup),
        commissionAmount: ZERO,
        netPayable: newNet,
        exchangeRate: rate.exchangeRate,
        amountPaid: newHeld.toString(),
        paymentStatus: derivePaymentStatus(newNet, newHeld, false),
      });
      // A refund lands in the wallet: let it pay off other bookings still owing.
      await this.applyWalletToDues(tx, latest, adminId);
      if (b.invoice) {
        await tx.upsertInvoice(id, {
          invoiceAmount: newNet,
          invoicePayType: b.invoice.invoicePayType,
          invoiceStatus: b.invoice.invoiceStatus,
          transactionCode: b.invoice.transactionCode,
          invoiceNote: `Amended; price change ${delta.toString()}`,
        });
      }
      await tx.resolveAmendment(pending.id, {
        status: "APPROVED",
        priceDelta: delta,
        resolutionNote: dto.note ?? null,
        resolvedAt: now,
        resolvedById: adminId,
      });
      await this.audit(
        tx,
        { kind: "admin", userId: adminId },
        "booking.amendment_resolved",
        "Amendment approved",
        id,
        {
          partnerId,
          amendmentId: pending.id,
          outcome: "APPROVED",
          oldNet: oldNet.toString(),
          newNet: newNet.toString(),
          delta: delta.toString(),
          pax: newPax,
          departureId: newDepartureId,
        },
      );
      return { delta, orphanFiles };
    });
    await this.travellerFiles.removeQuietly(out.orphanFiles);
    return { ...(await this.getAdminBooking(id)), priceDelta: out.delta };
  }

  // ═════════════════════════════ scheduled payment lifecycle ═════════════════════════════

  private async notifyPartner(
    partnerId: string,
    subject: string,
    html: string,
  ): Promise<void> {
    try {
      for (const to of await this.repository.findPartnerNotifyEmails(partnerId))
        void sendMail({ to, subject, html });
    } catch {
      // a notification problem must never undo a state change
    }
  }

  /** Confirmed bookings whose trip has ended become COMPLETED. */
  async completeDeparted(now: Date): Promise<number> {
    let n = 0;
    for (const c of await this.repository.findDeparted(now, 500)) {
      const ok = await this.repository.withTransaction(async (tx) => {
        await tx.lockBooking(c.id);
        const b = await tx.findBooking(c.id);
        if (
          !b ||
          b.b2bStatus !== "CONFIRMED" ||
          b.endDate.getTime() >= now.getTime()
        )
          return false;
        await tx.updateBooking(c.id, { b2bStatus: "COMPLETED" });
        await this.audit(
          tx,
          { kind: "system", userId: "payment-sweeper" },
          "booking.completed",
          "Booking completed",
          c.id,
          { partnerId: c.b2bPartnerId, reference: bookingRef(b.bookingNumber) },
        );
        return true;
      });
      if (ok) n += 1;
    }
    return n;
  }

  /** One pass of the booking sweep (idempotent, so overlapping runs are harmless). */
  async sweepBookings(now = new Date()): Promise<{ completed: number }> {
    return { completed: await this.completeDeparted(now) };
  }

  // ═════════════════════════════ reads ═════════════════════════════

  /** Another user's booking is indistinguishable from a missing one when the viewer is limited to their own. */
  private assertVisible(
    row: { b2bCreatedById: string | null },
    owner: string | undefined,
  ): void {
    if (owner && row.b2bCreatedById !== owner)
      throw new ApiError(404, "Booking not found");
  }

  /** What is still owed — derived, never stored. */
  private paymentSummary(b: {
    netPayable: Prisma.Decimal | null;
    amountPaid: Prisma.Decimal;
    b2bStatus: string | null;
  }) {
    const net = new Dec((b.netPayable ?? ZERO).toString());
    const paid = new Dec(b.amountPaid.toString());
    const open = (DUE_STATUSES as readonly string[]).includes(b.b2bStatus ?? "");
    return { outstanding: open ? Dec.max(ZERO, net.minus(paid)) : ZERO };
  }

  private async bookingView<
    T extends {
      id: string;
      bookingNumber: number;
      netPayable: Prisma.Decimal | null;
      amountPaid: Prisma.Decimal;
      paymentStatus: BookingPaymentStatus | null;
      b2bStatus: string | null;
      endDate: Date;
      package: { title: string } | null;
      travellers: {
        id: string;
        nationality: string;
        dateOfBirth: Date | null;
        passportNo: string | null;
        passportExpiry: Date | null;
        idType: string | null;
      }[];
    },
  >(b: T) {
    const [ledger, payments, proofs, docs] = await Promise.all([
      this.repository.findBookingLedgerRead(b.id),
      this.repository.findBookingPaymentsRead(b.id),
      this.repository.findProofsForBookingRead(b.id),
      this.repository.findTravellerDocsRead(b.id),
    ]);
    const settlement = this.withManual(
      summariseSettlement(ledger),
      new Dec(b.amountPaid.toString()),
    );
    const title = b.package?.title ?? "";
    // Per pilgrim: uploaded files, what is still missing for this trip, and problems worth flagging.
    const travellers = b.travellers.map((t) => {
      const mine = docs.filter((d) => d.travellerId === t.id);
      const issues: TravellerIssue[] = travellerIssues(t, {
        endDate: b.endDate,
        packageTitle: title,
      });
      return {
        ...t,
        documents: mine,
        requiredDocs: requiredDocTypes(t, title),
        missingDocs: missingDocTypes(
          t,
          title,
          mine.map((d) => d.docType),
        ),
        issues,
      };
    });
    const ready = travellers.filter(
      (t) =>
        t.missingDocs.length === 0 &&
        !t.issues.some((i) => i.code === "DETAILS_MISSING"),
    ).length;
    return {
      kind: "BOOKING" as const,
      ...b,
      travellers,
      docsReady: { ready, total: travellers.length },
      reference: bookingRef(b.bookingNumber),
      settlement,
      ledger,
      payments,
      proofs,
      ...this.paymentSummary(b),
    };
  }

  async getPartnerBooking(partnerId: string, id: string, owner?: string) {
    const b = await this.repository.findBooking(id);
    if (b && b.channel === "B2B" && b.b2bPartnerId === partnerId) {
      this.assertVisible(b, owner);
      return this.bookingView(b);
    }
    const c = await this.repository.findCustomBooking(id);
    if (c && c.channel === "B2B" && c.b2bPartnerId === partnerId) {
      this.assertVisible(c, owner);
      return customView(c);
    }
    throw new ApiError(404, "Booking not found"); // another tenant's id is indistinguishable from a missing one
  }

  async getAdminBooking(id: string) {
    const b = await this.repository.findBooking(id);
    if (b && b.channel === "B2B") return this.bookingView(b);
    const c = await this.repository.findCustomBooking(id);
    if (c && c.channel === "B2B") return customView(c);
    throw new ApiError(404, "Booking not found");
  }

  private paymentFilter(
    dto: ListBookingsQueryDtoType,
  ): Prisma.BookingWhereInput {
    return {
      ...(dto.packageId ? { packageId: dto.packageId } : {}),
      ...(dto.departureId ? { departureId: dto.departureId } : {}),
      ...createdBetween(dto),
      ...(dto.paymentStatus ? { paymentStatus: dto.paymentStatus } : {}),
      ...(dto.due
        ? {
            b2bStatus: { in: [...DUE_STATUSES] },
            paymentStatus: { in: ["UNPAID", "PARTIALLY_PAID"] },
          }
        : {}),
    };
  }

  async listPartner(
    partnerId: string,
    dto: ListBookingsQueryDtoType,
    owner?: string,
  ) {
    const pagination = new PaginationQueryDto({
      page: dto.page,
      perPage: dto.perPage,
    });
    if (dto.kind === "CUSTOM") {
      const where: Prisma.CustomBookingWhereInput = {
        ...(dto.status ? { b2bStatus: dto.status } : {}),
        ...(owner ? { b2bCreatedById: owner } : {}),
      };
      const { items, total } = await this.repository.listPartnerCustomBookings(
        partnerId,
        where,
        pagination.skip,
        pagination.take,
      );
      return PaginationDto.create({
        items: items.map((c) => (customView(c))),
        page: pagination.page,
        perPage: pagination.perPage,
        total,
      });
    }
    const where: Prisma.BookingWhereInput = {
      ...(dto.status ? { b2bStatus: dto.status } : {}),
      ...(owner ? { b2bCreatedById: owner } : {}),
      ...this.paymentFilter(dto),
      ...(dto.q ? { OR: searchWhere(dto.q) } : {}),
    };
    const { items, total } = await this.repository.listPartnerBookings(
      partnerId,
      where,
      pagination.skip,
      pagination.take,
    );
    return PaginationDto.create({
      items: items.map((b) => ({
        kind: "BOOKING" as const,
        ...b,
        reference: bookingRef(b.bookingNumber),
        ...this.paymentSummary(b),
      })),
      page: pagination.page,
      perPage: pagination.perPage,
      total,
    });
  }

  async listAdmin(dto: ListBookingsQueryDtoType) {
    const pagination = new PaginationQueryDto({
      page: dto.page,
      perPage: dto.perPage,
    });
    if (dto.kind === "CUSTOM") {
      const { items, total } = await this.repository.listAdminCustomBookings(
        customBookingFilter(dto),
        pagination.skip,
        pagination.take,
      );
      return PaginationDto.create({
        items: items.map((c) => (customView(c))),
        page: pagination.page,
        perPage: pagination.perPage,
        total,
      });
    }
    const where: Prisma.BookingWhereInput = {
      ...(dto.status ? { b2bStatus: dto.status } : {}),
      ...(dto.partnerId ? { b2bPartnerId: dto.partnerId } : {}),
      ...this.paymentFilter(dto),
      ...(dto.q ? { OR: searchWhere(dto.q) } : {}),
    };
    const { items, total } = await this.repository.listAdminBookings(
      where,
      pagination.skip,
      pagination.take,
      dto.due === true,
    );
    return PaginationDto.create({
      items: items.map((b) => ({
        kind: "BOOKING" as const,
        ...b,
        reference: bookingRef(b.bookingNumber),
        ...this.paymentSummary(b),
      })),
      page: pagination.page,
      perPage: pagination.perPage,
      total,
    });
  }
}
