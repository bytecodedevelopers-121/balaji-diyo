// Copied from frontend-admin/src/types/b2b.ts — keep in sync (shared package is a later cleanup).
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
  roleId?: string;
  role?: { id: string; name: string; b2bPartnerId: string | null };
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
export interface AdminPartnerDetail extends B2BPartnerProfile {
  users: TeamUser[];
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

// ── Phase 2: catalog, quotes, allotments ─────────────────

export type RateSource = "AGENT_PRICE" | "PACKAGE_B2B_NET" | "TIER_PRICE_GROUP" | "DEPARTURE_DEFAULT" | "PACKAGE_DEFAULT";

export interface PolicyIssue {
  code: string;
  message: string;
}

export interface RateSummary {
  rateSource: RateSource;
  currency: string;
  paxCount: number;
  unitPrice: string;
  /** Your agency price per person in USD, before conversion (agency prices only). */
  agentUnitPriceUsd?: string | null;
  /** USD→currency rate the agency price was converted at (null = no conversion). */
  exchangeRate?: string | null;
  netPayable: string;
  grossAmount: string;
  eligible: boolean;
  reasons: PolicyIssue[];
}

export interface CatalogAvailability {
  capacityTracked: boolean;
  available: number | null;
  source: "ALLOTMENT" | "POOL";
  allotmentReleaseAt: string | null;
}

export interface CatalogDeparture {
  id: string;
  departureDate: string;
  departureStatus: string;
  bookable: boolean;
  cutoffAt: string | null;
  availability: CatalogAvailability;
  rate: RateSummary;
}

export type AgentPriceCurrency = "NPR" | "INR" | "USD";
/** Your agency price: set in USD; NPR / INR are its live conversions (NRB rate). */
export interface AgentPrice { currency: AgentPriceCurrency; price: string }

export interface CatalogPackageRow {
  agentPrices: AgentPrice[];
  /** The agency's wallet currency: it books and pays in this currency. */
  settlementCurrency: string;
  id: string;
  title: string;
  abstract: string | null;
  duration: string;
  durationType: string;
  groupSize: string | null;
  price: string;
  isFeatured: boolean;
  upcomingDepartures: number;
  nextDeparture: CatalogDeparture | null;
  rate: RateSummary;
}

export interface CatalogItineraryDay {
  id: string;
  day: string;
  title: string | null;
  summary: string | null;
  accommodation: string | null;
  meals: string | null;
  elevation: string | null;
}

export interface CatalogPackageDetail {
  id: string;
  title: string;
  abstract: string | null;
  details: string | null;
  highlights: string | null;
  costIncludesText: string | null;
  costExcludesText: string | null;
  duration: string;
  durationType: string;
  groupSize: string | null;
  maxAltitude: string | null;
  isFeatured: boolean;
  facts: { destination: string | null; grade: string | null; style: string | null; meals: string | null; accommodation: string | null; transportation: string | null };
  itinerary: CatalogItineraryDay[];
  price: string;
  priceGroups: { packageTier: string; minPeople: number; maxPeople: number; unitPrice: string; offerUnitPrice: string | null }[];
  agentPrices: AgentPrice[];
  settlementCurrency: string;
  /** The price that applies now (next departure, or today), with its source. */
  rate: RateSummary;
  departures: CatalogDeparture[];
}

export interface Quote extends RateSummary {
  packageId: string;
  packageTitle: string;
  departureId: string | null;
  travelDate: string;
  baseRateSource: string;
  cutoffAt: string | null;
  warnings: PolicyIssue[];
  availability: { source: "ALLOTMENT" | "POOL"; available: number | null; allotmentReleaseAt: string | null } | null;
}

export interface QuoteInput {
  packageId: string;
  departureId?: string;
  travelDate?: string;
  paxCount: number;
}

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

export interface LedgerEntry {
  id: string;
  direction: "DEBIT" | "CREDIT";
  entryType: LedgerEntryType;
  amount: string;
  currency: string;
  balanceAfter: string;
  referenceType: string | null;
  referenceId: string | null;
  /** The booking this entry belongs to, when there is one. */
  booking?: { id: string; reference: string } | null;
  description: string | null;
  createdAt: string;
}

export interface WalletSummary {
  currency: string;
  walletBalance: string;
  /** Still owed on bookings the wallet could not cover; topping up pays it off automatically. */
  amountDue: string;
  dueBookings: number;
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

export interface ClientDetail {
  id: string;
  status: "ACTIVE" | "ARCHIVED";
  fullName: string;
  gender: string | null;
  email: string;
  dateOfBirth: string | null;
  nationality: string;
  countryCode: string;
  mobileNumber: string | null;
  passportNo: string | null;
  passportExpiry: string | null;
  idType: IdType | null;
  emergencyContact: string | null;
  dietary: string | null;
  trips: { bookingId: string; reference: string; packageTitle: string | null; startDate: string; status: BookingStatus | null }[];
  /** False while the client is on an open booking. */
  canArchive: boolean;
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
  refunded: string;
}

export interface B2BBooking {
  kind: "BOOKING";
  pickupDetails?: string | null;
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
  agentMarkup: string | null;
  commissionAmount: string | null;
  netPayable: string | null;
  /** Currency of every amount on this booking (the agency's settlement currency). Null on very old rows = USD. */
  currency: string | null;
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
  b2bPartner?: { id: string; partnerCode: string; legalName: string; currency?: string };
  packageId: string;
  package: { id: string; title: string };
  startDate: string;
  endDate: string | null;
  numberOfTraveller: number;
  specialRequirement: string | null;
  netPayable: string | null;
  /** The agency's settlement currency (custom bookings are agreed in it). */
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
  dateOfBirth?: string;
  passportExpiry?: string;
  idType?: IdType;
  emergencyContact?: string;
  dietary?: string;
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
      startDate: string; // the end date follows from the package duration
      travellers: (TravellerInput & { gender: string })[];
      specialRequirement?: string;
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

// ── Staff operations (internal users working in the portal) ────────────────
/** Totals across agencies: one amount per currency, never added across currencies. */
export type MoneyTotals = { currency: string; amount: string }[];

export interface ReportOverview {
  period: { from: string; to: string };
  partners: Partial<Record<B2BPartnerStatus, number>>;
  bookings: { status: BookingStatus | null; count: number; travellers: number; netPayable: MoneyTotals }[];
  money: { collected: MoneyTotals; receivable: MoneyTotals; awaitingVerification: { count: number; amount: MoneyTotals } };
  topPartners: { partnerId: string | null; legalName: string; partnerCode: string; currency: string; bookings: number; travellers: number; netPayable: string; paid: string; outstanding: string }[];
  departureFill: { id: string; packageTitle: string; departureDate: string; totalSeats: number | null; booked: number }[];
}

export interface DepartureReportRow {
  id: string; packageId: string; packageTitle: string; departureDate: string; totalSeats: number | null; booked: number;
  b2bBookings: number; pilgrims: number; pilgrimsReady: number; outstanding: MoneyTotals;
}

export interface LookupDeparture { id: string; departureDate: string; totalSeats: number | null; bookedSeats?: number; cutoffHours?: number | null; departureStatus?: string }

export interface AgencyRole { id: string; name: string; description: string | null; builtIn: boolean; permissions: string[]; members: number }
export interface AgencyRoles { roles: AgencyRole[]; catalogue: string[] }

// ── Ops wallet console (all agencies) ────────────────────────────────────────

/** One agency's wallet (GET /admin/b2b/wallets). */
export interface OpsWalletRow {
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
  lastEntry: { createdAt: string; entryType: LedgerEntryType; direction: "DEBIT" | "CREDIT"; amount: string; currency: string } | null;
}

export interface OpsMoneyFlow { amount: string; count: number }

/** Totals per settlement currency; never summed across currencies (GET /admin/b2b/wallets/summary). */
export interface OpsWalletTotals {
  windowDays: number;
  since: string;
  totalWallets: number;
  byCurrency: { currency: string; wallets: number; totalBalance: string; emptyWallets: number; negativeWallets: number; credits: OpsMoneyFlow; debits: OpsMoneyFlow }[];
}

/** A ledger entry in the cross-agency feed, with its agency (GET /admin/b2b/ledger). */
export interface OpsLedgerEntry extends LedgerEntry {
  partnerId: string;
  partner: { id: string; partnerCode: string; legalName: string };
}
