import {
  Prisma,
  type B2BPaymentStatus as BookingPaymentStatus,
} from "@prisma/client";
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
  assertSettlesIn,
  type LockedPartner,
} from "../b2b-finance/settlement-currency";
import { sendMail } from "../../lib/mail";
import { fallbackAdminRecipients } from "../../config/mail";
import { adminPanelLink } from "../../config/admin-panel";
import {
  BOOKING_SUBMITTED_KEY,
  type BookingSubmittedVariables,
} from "../email-template/email-template.definitions";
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
  hasIdentityDoc,
  type TravellerFacts,
} from "../b2b-traveller/traveller.rules";
import { daysUntil, derivePaymentStatus } from "./booking.policy";
import {
  AmendBookingDtoType,
  ApproveBookingDtoType,
  CancelBookingDtoType,
  ListBookingsQueryDtoType,
  OnRequestBookingDtoType,
  RejectBookingDtoType,
  RequestChangesDtoType,
  ResubmitBookingDtoType,
  UpdateBookingDtoType,
  ResolveAmendmentDtoType,
  SavedTravellerDto,
  type SavedTravellerDtoType,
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
  travellers: z.array(SavedTravellerDto).optional(),
});

const DAY_MS = 86_400_000;

const bookingRef = (n: number): string => `BA-${n}`;
/** Custom requests have no number; staff search for them by this. */
const customRef = (id: string): string => `CUSTOM-${id.slice(-6).toUpperCase()}`;

const emailDate = (d: Date): string =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const emailMoney = (currency: string, amount: { toString(): string }): string =>
  `${currency} ${Number(amount.toString()).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Exactly one lead traveller; defaults to the first. */
const toTravellerRows = (list: SavedTravellerDtoType[]): TravellerRow[] => {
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

/** Staff may approve onto a full or closed departure, but never onto one that was cancelled or has left. */
const assertDepartureRuns = (dep: LockedDeparture, now: Date): void => {
  if (/^cancell?ed$/i.test(dep.departureStatus.trim()))
    throw new ApiError(409, "This departure has been cancelled");
  if (dep.departureDate.getTime() <= now.getTime())
    throw new ApiError(409, "This departure has already left");
};

const startOfTodayUtc = (): number => new Date().setUTCHours(0, 0, 0, 0);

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

/** B2B bookings are paid by bank transfer: finance verifies each receipt against its booking. */
const B2B_PAY_TYPE = "B2B_TRANSFER";

/** Custom bookings carry no currency of their own: their agreed amounts are in the agency's settlement currency. */
const customView = <C extends { b2bPartner: { currency: string } | null }>(c: C) => ({
  kind: "CUSTOM" as const,
  ...c,
  currency: c.b2bPartner?.currency ?? BASE_CATALOG_CURRENCY,
});

type TravellerDocs = Awaited<ReturnType<B2BFinanceRepository["findTravellerDocsRead"]>>;

/** Per pilgrim: uploaded files, what is still missing for this trip, and problems worth flagging. */
const travellersView = <T extends TravellerFacts & { id: string }>(
  rows: T[],
  docs: TravellerDocs,
  endDate: Date,
  title: string,
) => {
  const travellers = rows.map((t) => {
    const mine = docs.filter((d) => d.travellerId === t.id);
    const have = mine.map((d) => d.docType);
    return {
      ...t,
      documents: mine,
      requiredDocs: requiredDocTypes(t, title),
      missingDocs: missingDocTypes(t, title, have),
      /** The compulsory document isn't there, so the booking can't be approved. */
      identityMissing: !hasIdentityDoc(t, title, have),
      issues: travellerIssues(t, { endDate, packageTitle: title }),
    };
  });
  const ready = travellers.filter(
    (t) =>
      t.missingDocs.length === 0 &&
      !t.issues.some((i) => i.code === "DETAILS_MISSING"),
  ).length;
  return { travellers, ready };
};

export class B2BBookingService {
  constructor(
    private repository: B2BFinanceRepository,
    // Pilgrim document files; removed when an approved amendment replaces the traveller list.
    private travellerFiles: { removeQuietly(keys: string[]): Promise<void> },
  ) {}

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
      paymentOptions: B2B_PAY_TYPE,
      // B2B prices are NET with no agent markup, so the booking total is what the agency owes.
      totalPrice: a.rate.netPayable,
      payablePercentage: 100,
      channel: "B2B",
      b2bPartnerId: a.partnerId,
      b2bStatus: "PENDING_APPROVAL", // staff approve every agency booking
      b2bCreatedById: a.createdById ?? null,
      commissionAmount: ZERO, // legacy column: B2B prices are NET
      netPayable: a.rate.netPayable,
      currency: a.rate.currency,
      exchangeRate: a.rate.exchangeRate,
      // Starts unpaid: the full price is due until finance verifies the agency's transfers.
      paymentStatus: "UNPAID",
      amountPaid: 0,
      travellers: { create: a.travellers },
    };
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

  /** Queues the "awaiting approval" email to staff; it commits or rolls back with the submission itself. No traveller PII. */
  private async notifyStaff(
    tx: FinanceTx,
    a: {
      bookingId: string;
      partnerId: string;
      userId: string;
      message?: string | null;
    } & Pick<
      BookingSubmittedVariables,
      "submissionType" | "bookingRef" | "packageName" | "totalPrice"
    > & { startDate: Date; travellers: number },
  ): Promise<void> {
    const variables: BookingSubmittedVariables = {
      ...(await tx.findSubmitter(a.partnerId, a.userId)),
      submissionType: a.submissionType,
      bookingRef: a.bookingRef,
      packageName: a.packageName,
      startDate: emailDate(a.startDate),
      travellerCount: String(a.travellers),
      totalPrice: a.totalPrice,
      agencyMessage: a.message || "—",
      reviewUrl: adminPanelLink(`/b2b/bookings/${a.bookingId}`),
    };
    await tx.queueEmail({
      templateKey: BOOKING_SUBMITTED_KEY,
      variables,
      relatedId: a.bookingId,
      fallbackRecipients: fallbackAdminRecipients,
    });
  }

  // ═════════════════════════════ payments ═════════════════════════════

  /** Appends one row to the booking's payment history (immutable). */
  private async recordPayment(
    tx: FinanceTx,
    a: {
      bookingId: string;
      partnerId: string;
      amount: Dec;
      proofId: string;
      note?: string;
      userId?: string;
    },
  ) {
    // A receipt is always in its booking's currency (legacy B2B bookings without one were USD).
    const currency = (await tx.findBookingCurrency(a.bookingId)) ?? "USD";
    return tx.insertBookingPayment({
      bookingId: a.bookingId,
      partnerId: a.partnerId,
      currency,
      receiptNo: await tx.nextReceiptNo(),
      amount: a.amount.toString(),
      proofId: a.proofId,
      note: a.note ?? null,
      createdById: a.userId ?? null,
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
    const status = derivePaymentStatus(net, held);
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
   * row is already locked); takes the booking lock itself.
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
        `This booking is ${(b.b2bStatus ?? "closed").toLowerCase().replace(/_/g, " ")} and no longer accepts payments. Reject the receipt.`,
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
          createdById: userId,
          pickupDetails:
            [
              dto.pickupDetails,
              dto.specialRequirement && `Request: ${dto.specialRequirement}`,
            ]
              .filter(Boolean)
              .join(" | ") || null,
        }),
      );

      // No seats are taken and nothing is due while ops review: both happen on approval.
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
      await this.notifyStaff(tx, {
        bookingId: booking.id,
        partnerId,
        userId,
        submissionType: "New booking",
        bookingRef: bookingRef(booking.bookingNumber),
        packageName: reqPkg.title,
        startDate: booking.startDate,
        travellers: dto.paxCount,
        totalPrice: emailMoney(rate.currency, rate.netPayable),
        message: dto.specialRequirement,
      });
      return booking.id;
    });
    return this.getPartnerBooking(partnerId, bookingId);
  }

  private async onRequestCustom(
    partnerId: string,
    userId: string,
    dto: Extract<OnRequestBookingDtoType, { kind: "CUSTOM" }>,
  ) {
    if (dto.startDate.getTime() < startOfTodayUtc())
      throw ApiError.badRequest("Choose a start date that is not in the past");
    const id = await this.repository.withTransaction(async (tx) => {
      await this.lockActivePartner(tx, partnerId);
      const inputs = await tx.findPricingInputs(partnerId, dto.packageId);
      if (!inputs.pkg) throw new ApiError(404, "Package not found");
      const endDate = endDateFor(dto.startDate, inputs.pkg.duration, inputs.pkg.durationType);
      assertTravellerRules(toTravellerRows(dto.travellers), endDate, inputs.pkg.title);
      const custom = await tx.createCustomBooking({
        packageId: dto.packageId,
        startDate: dto.startDate,
        endDate,
        numberOfTraveller: dto.travellers.length,
        specialRequirement: dto.specialRequirement ?? null,
        channel: "B2B",
        b2bPartnerId: partnerId,
        b2bStatus: "PENDING_APPROVAL",
        b2bCreatedById: userId,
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
      await this.notifyStaff(tx, {
        bookingId: custom.id,
        partnerId,
        userId,
        submissionType: "Custom request",
        bookingRef: customRef(custom.id),
        packageName: inputs.pkg.title,
        startDate: dto.startDate,
        travellers: dto.travellers.length,
        totalPrice: "To be quoted",
        message: dto.specialRequirement,
      });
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
      assertDepartureRuns(dep, now);
      assertSettlesIn(partner, booking.currency, "This booking");
      await this.assertIdentityDocs(tx, booking);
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

      await tx.upsertInvoice(booking.id, {
        invoiceAmount: net,
        invoicePayType: B2B_PAY_TYPE,
        invoiceStatus: 0,
        invoiceNote: `Approved. ${net.toString()} due`,
        transactionCode: `B2B-${booking.id}`,
      });
      await tx.updateBooking(booking.id, {
        b2bStatus: "CONFIRMED",
        paymentOptions: B2B_PAY_TYPE,
        b2bStatusReason: dto.note ?? null,
        confirmedAt: now,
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
      await this.lockActivePartner(tx, partnerId);
      await tx.lockCustomBooking(id);
      const custom = await tx.findCustomBooking(id);
      if (!custom || custom.b2bStatus !== "PENDING_APPROVAL")
        throw new ApiError(409, "Custom booking is not awaiting approval");
      if (custom.startDate.getTime() < startOfTodayUtc())
        throw new ApiError(409, "The requested start date has passed");
      await this.assertIdentityDocs(tx, custom);
      await tx.updateCustomBooking(id, {
        b2bStatus: "CONFIRMED",
        netPayable: net,
        b2bStatusReason: dto.note ?? null,
      });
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
        },
      );
    });
  }

  /** No booking is approved until every traveller's passport (or accepted ID) is on file. */
  private async assertIdentityDocs(
    tx: FinanceTx,
    b: {
      id: string;
      package: { title: string } | null;
      travellers: { id: string; fullName: string; nationality: string }[];
    },
  ): Promise<void> {
    const docs = await tx.findTravellerDocTypes(b.id);
    const title = b.package?.title ?? "";
    const missing = b.travellers.filter(
      (t) => !hasIdentityDoc(t, title, docs.filter((d) => d.travellerId === t.id).map((d) => d.docType)),
    );
    if (missing.length > 0)
      throw new ApiError(
        409,
        `Passport photo page missing for ${missing.map((t) => t.fullName).join(", ")}. The agency must upload it before this can be approved.`,
      );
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
      await this.notifyStaff(tx, {
        bookingId: id,
        partnerId,
        userId,
        submissionType: "Resubmitted booking",
        bookingRef: bookingRef(b.bookingNumber),
        packageName: b.package?.title ?? "—",
        startDate: b.startDate,
        travellers: b.numberOfTraveller,
        totalPrice: emailMoney(b.currency ?? BASE_CATALOG_CURRENCY, b.netPayable ?? b.totalPrice),
        message: dto.message,
      });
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
          cancelledAt: new Date(),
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
    dto: CancelBookingDtoType,
  ) {
    const pre = await this.repository.findBooking(id);
    if (!pre) return this.cancelCustom(actor, id, dto.reason);
    if (pre.channel !== "B2B" || !pre.b2bPartnerId)
      throw new ApiError(404, "Booking not found");
    if (actor.kind === "partner" && pre.b2bPartnerId !== actor.partnerId)
      throw new ApiError(404, "Booking not found"); // tenant isolation
    if (actor.kind === "partner") this.assertVisible(pre, undefined);
    const partnerId = pre.b2bPartnerId;
    await this.repository.withTransaction(async (tx) => {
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
      const paid = new Dec(b.amountPaid.toString());
      // Otherwise an agency could cancel a trip that already ran and owe nothing for it.
      if (actor.kind === "partner" && (DUE_STATUSES as readonly string[]).includes(b.b2bStatus ?? "") && daysUntil(b.startDate, now) < 0)
        throw new ApiError(
          409,
          "The departure date has passed; contact support to cancel",
        );
      // Nothing more is due once cancelled. Payments already received stay on the booking.
      await this.releaseBookingSeats(tx, id);
      if (b.invoice) {
        await tx.upsertInvoice(id, {
          invoiceAmount: paid,
          invoicePayType: b.invoice.invoicePayType,
          invoiceStatus: b.invoice.invoiceStatus,
          transactionCode: b.invoice.transactionCode,
          invoiceNote: `Cancelled. ${paid.toString()} received`,
        });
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

      await tx.updateBooking(id, {
        b2bStatus: "CANCELLED",
        b2bStatusReason: reason,
        cancelledAt: now,
      });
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
          paid: paid.toString(),
        },
      );
    });
    return actor.kind === "partner"
      ? this.getPartnerBooking(actor.partnerId, id)
      : this.getAdminBooking(id);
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

      // A new price only changes what is due: payments already received stay on the booking.
      const paid = new Dec(b.amountPaid.toString());
      const paymentStatus = derivePaymentStatus(newNet, paid);

      if (seatsChange) {
        await this.takeBookingSeats(tx, id, newDepartureId, allotmentId, newPax);
      }
      let orphanFiles: string[] = [];
      const pkg = inputs.pkg as NonNullable<typeof inputs.pkg>;
      const endDate = endDateFor(
        depPair.dep.departureDate,
        pkg.duration,
        pkg.durationType,
      );
      // Moving to a later trip can leave a passport that was fine before too close to its expiry.
      if (!payload.travellers && newDepartureId !== b.departureId)
        assertTravellerRules(b.travellers, endDate, pkg.title);
      if (payload.travellers) {
        const rows = toTravellerRows(payload.travellers);
        assertTravellerRules(rows, endDate, pkg.title);
        orphanFiles = await tx.findTravellerDocKeys(id); // uploaded documents belong to the old traveller rows
        await tx.replaceTravellers(id, rows);
      }

      await tx.updateBooking(id, {
        b2bStatus: "CONFIRMED",
        numberOfTraveller: newPax,
        departureId: newDepartureId,
        startDate: depPair.dep.departureDate,
        endDate,
        totalPrice: rate.netPayable.plus(legacyMarkup),
        commissionAmount: ZERO,
        netPayable: newNet,
        exchangeRate: rate.exchangeRate,
        paymentStatus,
      });
      if (b.invoice) {
        await tx.upsertInvoice(id, {
          invoiceAmount: newNet,
          invoicePayType: b.invoice.invoicePayType,
          invoiceStatus: paymentStatus === "PAID" ? 1 : 0,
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
    const [payments, proofs, docs] = await Promise.all([
      this.repository.findBookingPaymentsRead(b.id),
      this.repository.findProofsForBookingRead(b.id),
      this.repository.findTravellerDocsRead(b.id),
    ]);
    const { travellers, ready } = travellersView(b.travellers, docs, b.endDate, b.package?.title ?? "");
    return {
      kind: "BOOKING" as const,
      ...b,
      travellers,
      docsReady: { ready, total: travellers.length },
      reference: bookingRef(b.bookingNumber),
      payments,
      proofs,
      ...this.paymentSummary(b),
    };
  }

  private async customDetail<
    T extends {
      id: string;
      startDate: Date;
      endDate: Date | null;
      package: { title: string } | null;
      b2bPartner: { currency: string } | null;
      travellers: (TravellerFacts & { id: string })[];
    },
  >(c: T) {
    const docs = await this.repository.findTravellerDocsRead(c.id);
    const { travellers, ready } = travellersView(c.travellers, docs, c.endDate ?? c.startDate, c.package?.title ?? "");
    return { ...customView(c), travellers, docsReady: { ready, total: travellers.length } };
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
      return this.customDetail(c);
    }
    throw new ApiError(404, "Booking not found"); // another tenant's id is indistinguishable from a missing one
  }

  async getAdminBooking(id: string) {
    const b = await this.repository.findBooking(id);
    if (b && b.channel === "B2B") return this.bookingView(b);
    const c = await this.repository.findCustomBooking(id);
    if (c && c.channel === "B2B") return this.customDetail(c);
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
