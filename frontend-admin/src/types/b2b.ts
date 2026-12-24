export type B2BPartnerStatus = "ACTIVE" | "SUSPENDED";
export type B2BUserRole = "AGENCY_ADMIN" | "BOOKING_AGENT" | "FINANCE_MANAGER" | "SALES_MARKETING" | "TOUR_OPERATOR";


export interface KycDocument {
  id: string;
  partnerId: string;
  docType: string;
  fileName: string | null;
  isVerified: boolean;
  verifiedAt: string | null;
  notes: string | null;
  createdAt: string;
}

export interface TeamUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  b2bRole: B2BUserRole | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface PartnerWallet {
  currency: string;
  walletBalance: string;
}

export interface B2BPartnerProfile {
  id: string;
  partnerCode: string;
  legalName: string;
  tradeName: string | null;
  email: string;
  phone: string | null;
  country: string;
  city: string | null;
  address: string | null;
  website: string | null;
  taxOrRegNumber: string | null;
  status: B2BPartnerStatus;
  kycVerifiedAt: string | null;
  rejectionReason: string | null;
  currency: string;
  kycDocuments: KycDocument[];
  wallet: PartnerWallet;
  createdAt: string;
}

/** GET /b2b/partner/me */
export interface MyPartner extends B2BPartnerProfile {
  myRole: B2BUserRole | null;
}

/** GET /admin/b2b/partners/:id */
export interface PartnerContact {
  id?: string;
  name: string;
  designation: string;
  phone: string | null;
  email: string | null;
  isPrimary: boolean;
}

export interface AdminPartnerDetail extends B2BPartnerProfile {
  users: TeamUser[];
  contacts: (PartnerContact & { id: string })[];
}

export interface AdminPartnerRow {
  id: string;
  partnerCode: string;
  legalName: string;
  tradeName: string | null;
  email: string;
  country: string;
  taxOrRegNumber: string | null;
  status: B2BPartnerStatus;
  currency: string;
  createdAt: string;
  kyc: { total: number; verified: number };
  _count: { users: number };
}

export interface RegisterPartnerInput {
  legalName: string;
  tradeName?: string;
  email: string;
  phone?: string;
  country: string;
  city?: string;
  address?: string;
  website?: string;
  taxOrRegNumber?: string;
  adminFirstName: string;
  adminLastName: string;
  adminEmail: string;
  adminPassword: string;
}

export interface KycUpload {
  /** Free-text document name chosen by staff, e.g. "PAN certificate". */
  docType: string;
  file: File;
}

export interface PartnerDecisionInput {
  status?: B2BPartnerStatus;
  rejectionReason?: string;
  currency?: string;
}

// ── Phase 2: allotments ─────────────────

export interface AdminAllotment {
  id: string;
  partnerId: string;
  departureId: string;
  allocatedSeats: number;
  bookedSeats: number;
  releaseBeforeHours: number;
  isActive: boolean;
  partner: { id: string; partnerCode: string; legalName: string };
  departure: { id: string; departureDate: string; totalSeats: number | null; bookedSeats: number; package: { id: string; title: string } };
}

// ── Phase 3: bookings, wallet, ledger ──────────────────────────────────────

export type BookingStatus = "PENDING_APPROVAL" | "CHANGES_REQUESTED" | "CONFIRMED" | "AMENDMENT_REQUESTED" | "CANCELLED" | "COMPLETED";
export type PaymentStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "PARTIALLY_REFUNDED" | "REFUNDED";
export type FundingMethod = "WALLET" | "TRANSFER";
export type LedgerEntryType = "WALLET_TOPUP" | "BOOKING_DEBIT" | "REFUND_CREDIT" | "COMMISSION_CREDIT" | "ADJUSTMENT";

/** An amount in one currency. Amounts in different currencies are listed side by side, never added up. */
export interface CurrencyAmount { currency: string; amount: string }
export interface CurrencyDue extends CurrencyAmount { count: number }

export interface LedgerEntry {
  id: string;
  direction: "DEBIT" | "CREDIT";
  entryType: LedgerEntryType;
  amount: string;
  currency: string;
  balanceAfter: string;
  referenceType: string | null;
  referenceId: string | null;
  description: string | null;
  createdAt: string;
  /** The booking this movement paid or refunded (agency ledger only). */
  booking?: { id: string; reference: string } | null;
}

/** One agency's wallet in the cross-agency console (GET /admin/b2b/wallets). */
export interface AdminWalletRow {
  id: string;
  partnerCode: string;
  legalName: string;
  tradeName: string | null;
  country: string;
  status: B2BPartnerStatus;
  currency: string;
  walletBalance: string;
  amountDue: string;
  dueBookings: number;
  /** Unpaid bookings in a currency other than the wallet's. */
  otherDues: CurrencyDue[];
  lastEntry: { createdAt: string; entryType: LedgerEntryType; direction: "DEBIT" | "CREDIT"; amount: string; currency: string } | null;
}

export interface WalletMoneyFlow { amount: string; count: number }

/** Totals per settlement currency (never summed across currencies). */
export interface AdminWalletTotals {
  windowDays: number;
  since: string;
  totalWallets: number;
  byCurrency: {
    currency: string;
    wallets: number;
    totalBalance: string;
    emptyWallets: number;
    negativeWallets: number;
    credits: WalletMoneyFlow;
    debits: WalletMoneyFlow;
  }[];
}

/** A ledger entry in the cross-agency feed, with its agency. */
export interface AdminLedgerEntry extends LedgerEntry {
  partnerId: string;
  partner: { id: string; partnerCode: string; legalName: string };
}

export interface WalletSummary {
  currency: string;
  walletBalance: string;
  amountDue: string;
  dueBookings: number;
  otherDues: CurrencyDue[];
}

export interface BookingTraveller {
  id: string;
  fullName: string;
  email: string;
  gender: string | null;
  nationality: string;
  countryCode: string;
  mobileNumber: string | null;
  passportNo: string | null;
  dateOfBirth?: string | null;
  passportExpiry?: string | null;
  idType?: IdType | null;
  emergencyContact?: string | null;
  dietary?: string | null;
  isLead: boolean;
  // Computed by the API for this trip
  documents?: TravellerDocument[];
  requiredDocs?: TravellerDocType[];
  missingDocs?: TravellerDocType[];
  issues?: { code: string; severity: "blocker" | "warning"; message: string }[];
}

export type IdType = "PASSPORT" | "AADHAAR" | "VOTER_ID" | "NATIONAL_ID";
export type TravellerDocType = "PASSPORT_FRONT" | "PASSPORT_BACK" | "PHOTO" | "ID_PROOF" | "MEDICAL_CERT" | "OTHER";
export const TRAVELLER_DOC_LABELS: Record<TravellerDocType, string> = {
  PASSPORT_FRONT: "Passport (photo page)", PASSPORT_BACK: "Passport (back page)", PHOTO: "Photo (white background)", ID_PROOF: "ID proof (Aadhaar / voter ID)", MEDICAL_CERT: "Medical certificate", OTHER: "Other document",
};
export interface TravellerDocument { id: string; travellerId: string; docType: TravellerDocType; fileName: string; createdAt: string }

export interface SavedClient {
  id: string;
  fullName: string;
  email: string;
  mobileNumber: string | null;
  nationality: string;
  idType: IdType | null;
  idMasked: string | null;
  passportExpiry: string | null;
  passportExpiringSoon: boolean;
  trips: number;
  lastTrip: { title: string | null; startDate: string };
}

export interface BookingAmendment {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reason: string | null;
  payload: { paxCount?: number; departureId?: string; travellers?: unknown[] };
  priceDelta: string | null;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface BookingSettlement {
  wallet: string;
  walletPaid: string;
  /** Paid by verified transfers, outside the wallet. */
  manual?: string;
  refunded: string;
}

export interface B2BBooking {
  kind: "BOOKING";
  id: string;
  bookingNumber: number;
  reference: string;
  b2bStatus: BookingStatus;
  b2bStatusReason: string | null;
  b2bPartnerId: string;
  b2bPartner?: { id: string; partnerCode: string; legalName: string };
  departureId: string | null;
  packageId: string | null;
  package: { id: string; title: string } | null;
  startDate: string;
  endDate: string;
  numberOfTraveller: number;
  fullName: string;
  email: string;
  paymentOptions: string;
  totalPrice: string;
  /** Null on very old bookings, which were all in USD. */
  currency: string | null;
  pickupDetails?: string | null;
  agentMarkup: string | null;
  commissionAmount: string | null;
  netPayable: string | null;
  // Payment tracking (separate from the booking status)
  paymentStatus: PaymentStatus | null;
  amountPaid: string;
  outstanding: string;
  payments?: BookingPayment[];
  proofs?: BookingProofLite[];
  docsReady?: { ready: number; total: number };
  travellers: BookingTraveller[];
  invoice: { id: string; invoiceAmount: string; invoicePayType: string; invoiceStatus: number; invoiceNote: string | null; transactionCode: string } | null;
  amendments: BookingAmendment[];
  settlement?: BookingSettlement;
  ledger?: LedgerEntry[];
  createdAt: string;
  replayed?: boolean;
  cancellation?: { amountPaid: string; penalty: string; refund: string; refundedToWallet: string; penaltyPct: number | null };
  priceDelta?: string;
}

export interface B2BCustomBooking {
  kind: "CUSTOM";
  id: string;
  b2bStatus: BookingStatus;
  b2bStatusReason: string | null;
  b2bPartnerId: string;
  b2bPartner?: { id: string; partnerCode: string; legalName: string };
  packageId: string;
  package: { id: string; title: string };
  startDate: string;
  endDate: string | null;
  numberOfTraveller: number;
  specialRequirement: string | null;
  netPayable: string | null;
  /** Custom requests are priced in the agency's settlement currency. */
  currency: string;
  fundingMethod: string | null;
  travellers: BookingTraveller[];
  createdAt: string;
}

export type AnyB2BBooking = B2BBooking | B2BCustomBooking;

export interface TravellerInput {
  fullName: string;
  email: string;
  gender?: string;
  nationality: string;
  countryCode: string;
  mobileNumber?: string;
  passportNo?: string;
  isLead?: boolean;
}

export interface InstantBookingInput {
  departureId: string;
  paxCount: number;
  travellers: TravellerInput[];
  fundingMethod: FundingMethod;
  pickupDetails?: string;
}

export type OnRequestInput =
  | {
      kind: "DEPARTURE";
      departureId: string;
      paxCount: number;
      travellers: TravellerInput[];
      fundingMethod: FundingMethod;
      specialRequirement?: string;
    }
  | {
      kind: "CUSTOM";
      packageId: string;
      startDate: string;
      endDate?: string;
      travellers: (TravellerInput & { gender: string })[];
      specialRequirement?: string;
      airportPickup?: boolean;
      airportDropoff?: boolean;
      travelInsurance?: boolean;
      fundingMethod: FundingMethod;
    };

export type LedgerAdjustmentInput =
  { kind: "ADJUSTMENT"; direction: "DEBIT" | "CREDIT"; amount: number; description: string };

// ── Phase 4: settlements, developer portal ────────────────────────────

export interface SettlementStatusRow { count: number; grossClientPrice: string; netPayable: string; commission: string; agentMarkup: string }

export interface SettlementSummary {
  period: { from: string; to: string };
  currency: string;
  bookings: { byStatus: Record<string, SettlementStatusRow>; totals: { count: number; grossClientPrice: string; netPayable: string } };
  commission: { earned: string; reversed: string; net: string };
  agentMarkup: string;
  ledger: {
    byType: { entryType: LedgerEntryType; direction: "DEBIT" | "CREDIT"; count: number; amount: string }[];
    topUps: string; bookingDebits: string; refunds: string; commissionPayouts: string; adjustmentsNet: string; cancellationPenaltiesRetained: string;
  };
  position: {
    opening: { wallet: string };
    closing: { wallet: string };
    movement: { wallet: string };
    reconciles: boolean;
    current: { wallet: string };
  };
}

export interface SettlementOverviewRow {
  id: string; partnerCode: string; legalName: string; status: B2BPartnerStatus; currency: string;
  walletBalance: string;
  period: { topUps: string; bookingDebits: string; refunds: string; commissionPayouts: string };
}

export type RecordSettlementInput =
  | { kind: "COMMISSION_CREDIT"; amount: number; description: string; settlementRef?: string }
  | { kind: "ADJUSTMENT"; direction: "DEBIT" | "CREDIT"; amount: number; description: string; settlementRef?: string };

export const WEBHOOK_EVENTS = ["booking.confirmed", "booking.approved", "booking.cancelled", "booking.rejected"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export interface ApiKeyMeta { id: string; name: string; keyPrefix: string; rateLimitRpm: number; isActive: boolean; lastUsedAt: string | null; expiresAt: string | null; createdAt: string }
export interface OneTimeKey { key: ApiKeyMeta; token: string; notice: string }

export interface WebhookDelivery {
  id: string; eventType: string; status: "PENDING" | "DELIVERED" | "FAILED"; attemptCount: number; maxAttempts: number;
  nextRetryAt: string | null; lastResponseCode: number | null; lastError: string | null; deliveredAt: string | null; createdAt: string;
}
export interface WebhookEndpoint { id: string; url: string; events: WebhookEvent[]; isActive: boolean; createdAt: string; updatedAt: string; deliveries?: WebhookDelivery[] }
export interface OneTimeSecret { endpoint: WebhookEndpoint; secret: string; notice: string }

// ── Manual payment proofs (pay by transfer, verified by finance staff) ──
export const PAYMENT_METHODS = [
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "IME_REMITTANCE", label: "IME / IndoNepal remittance" },
  { value: "ESEWA", label: "eSewa" },
  { value: "KHALTI", label: "Khalti" },
  { value: "FONEPAY", label: "Fonepay" },
  { value: "OTHER", label: "Other" },
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];
export type ProofStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface PaymentProof {
  id: string;
  partnerId: string;
  method: PaymentMethod;
  referenceNo: string;
  amount: string;
  currency: string;
  transferredAt: string | null;
  note: string | null;
  fileName: string;
  status: ProofStatus;
  receivedAmount: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  bookingId?: string | null;
  bookingRef?: string | null;
  partner?: { id: string; partnerCode: string; legalName: string; tradeName: string | null };
}

export interface BookingPayment {
  id: string;
  receiptNo: string;
  direction: "IN" | "OUT";
  source: "WALLET" | "MANUAL";
  amount: string;
  currency: string;
  note: string | null;
  createdAt: string;
}

export interface BookingProofLite {
  id: string;
  method: PaymentMethod;
  referenceNo: string;
  amount: string;
  currency: string;
  status: ProofStatus;
  receivedAmount: string | null;
  reviewNote: string | null;
  createdAt: string;
  fileName: string;
}

// ── Reports ──
export interface ReportOverview {
  period: { from: string; to: string };
  partners: Partial<Record<B2BPartnerStatus, number>>;
  bookings: { status: BookingStatus | null; count: number; travellers: number; netPayable: CurrencyAmount[] }[];
  money: { collected: CurrencyAmount[]; receivable: CurrencyAmount[]; awaitingVerification: { count: number; amount: CurrencyAmount[] } };
  topPartners: { partnerId: string | null; legalName: string; partnerCode: string; currency: string; bookings: number; travellers: number; netPayable: string; paid: string; outstanding: string }[];
  departureFill: { id: string; packageTitle: string; departureDate: string; totalSeats: number | null; booked: number }[];
}

export interface DepartureReportRow {
  id: string;
  packageId: string;
  packageTitle: string;
  departureDate: string;
  totalSeats: number | null;
  booked: number;
  b2bBookings: number;
  pilgrims: number;
  pilgrimsReady: number;
  outstanding: CurrencyAmount[];
}

interface DueSplit { amount: string; count: number; other: CurrencyDue[] }

/** GET /admin/b2b/partners/:id/summary. A section the viewer has no permission for is null, never zero. */
export interface PartnerSummary {
  currency: string;
  finance: null | {
    walletBalance: string;
    due: DueSplit;
    overdue: DueSplit;
    proofsPending: { count: number; amount: CurrencyAmount[] };
  };
  bookings: null | {
    awaitingApproval: number;
    amendmentRequests: number;
    nextDeparture: null | { kind: "BOOKING" | "CUSTOM"; reference: string; id: string; startDate: string; travellers: number; packageTitle: string | null };
  };
}

// ── Travel board (agencies by nearest travel date) ──
export interface TravelBoardAgency {
  id: string; partnerCode: string; legalName: string; tradeName: string | null; country: string; city: string | null;
  nextTravelDate: string; bookingCount: number; travellerCount: number;
}
export interface TravelBoardBooking {
  kind: "BOOKING" | "CUSTOM"; id: string; reference: string; startDate: string; endDate: string | null; pax: number; status: BookingStatus;
  netPayable: string | null; currency: string; leadClient: string | null;
  package: { id: string; title: string; destination: { id: string; title: string } } | null;
}

// ── Audit log ──
export interface B2BAuditEntry {
  id: string;
  createdAt: string;
  loggerType: string;
  loggerId: string;
  actionKey: string | null;
  actionTitle: string | null;
  partnerId: string | null;
  ipAddress: string | null;
  actor: { id: string; name: string | null; email: string } | null;
}
