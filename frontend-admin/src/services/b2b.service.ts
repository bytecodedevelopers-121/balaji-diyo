import api from "@/lib/axios";
import type { ApiResponse, PaginatedResponse } from "@/types/api.types";
import type { Departure } from "@/types/departure";
import type {
  DepartureReportRow,
  PaymentProof,
  PaymentStatus,
  ReportOverview,
  ProofStatus,
  RecordSettlementInput,
  SettlementOverviewRow,
  SettlementSummary,
  SlaPriority,
  SlaStatus,
  SlaTicket,
  AnyB2BBooking,
  B2BBooking,
  BookingStatus,
  FundingMethod,
  LedgerAdjustmentInput,
  LedgerEntry,
  WalletSummary,
  AdminAllotment,
  AdminContract,
  ContractInput,
  AdminPartnerDetail,
  AdminPartnerRow,
  B2BPartnerStatus,
  B2BTier,
  KycDocument,
  PartnerDecisionInput,
} from "@/types/b2b";

export interface PartnerListParams {
  page?: number;
  perPage?: number;
  status?: B2BPartnerStatus;
  tierId?: string;
  q?: string;
}

export interface CreatePartnerInput {
  legalName: string; tradeName?: string; email: string; phone?: string; country: string; city?: string; address?: string; website?: string; taxOrRegNumber?: string;
  tierId: string; creditLimit?: number; adminFirstName: string; adminLastName: string; adminEmail: string;
}

export const b2bAdminService = {
  issuePasswordReset: (partnerId: string, userId: string) =>
    api.post<ApiResponse<{ setupLink: string; email: string; expiresAt: string }>>(`/admin/b2b/partners/${partnerId}/users/${userId}/reset-password`).then((r) => r.data),

  createPartner: (data: CreatePartnerInput) =>
    api.post<ApiResponse<{ partner: { id: string; partnerCode: string; legalName: string }; user: { email: string }; setupLink: string }>>("/admin/b2b/partners", data).then((r) => r.data),

  partners: (params?: PartnerListParams) =>
    api.get<ApiResponse<PaginatedResponse<AdminPartnerRow>>>("/admin/b2b/partners", { params }).then((r) => r.data),

  partner: (id: string) => api.get<ApiResponse<AdminPartnerDetail>>(`/admin/b2b/partners/${id}`).then((r) => r.data),

  reviewDocument: (partnerId: string, data: { documentId: string; action: "VERIFY" | "REJECT"; notes?: string }) =>
    api.patch<ApiResponse<KycDocument>>(`/admin/b2b/partners/${partnerId}/kyc`, data).then((r) => r.data),

  decide: (partnerId: string, data: PartnerDecisionInput) =>
    api.patch<ApiResponse<AdminPartnerDetail>>(`/admin/b2b/partners/${partnerId}/decision`, data).then((r) => r.data),

  tiers: () => api.get<ApiResponse<B2BTier[]>>("/admin/b2b/tiers").then((r) => r.data),

  createTier: (data: Partial<B2BTier> & { name: string; code: string }) =>
    api.post<ApiResponse<B2BTier>>("/admin/b2b/tiers", toTierPayload(data)).then((r) => r.data),

  updateTier: (id: string, data: Partial<B2BTier>) =>
    api.patch<ApiResponse<B2BTier>>(`/admin/b2b/tiers/${id}`, toTierPayload(data)).then((r) => r.data),
};

// Decimal columns are strings in responses but the API validates numbers.
function toTierPayload(t: Partial<B2BTier>) {
  const { id: _id, _count, code, ...rest } = t as Partial<B2BTier> & { id?: string };
  void _id; void _count;
  return {
    ...rest,
    ...(code !== undefined ? { code } : {}),
    ...(rest.defaultCommissionPct !== undefined ? { defaultCommissionPct: Number(rest.defaultCommissionPct) } : {}),
    ...(rest.defaultCreditLimit !== undefined ? { defaultCreditLimit: Number(rest.defaultCreditLimit) } : {}),
    ...(rest.advancePct !== undefined ? { advancePct: Number(rest.advancePct) } : {}),
  };
}

/** Fetches a KYC file with the bearer token (an <a href> can't send it) and opens it in a new tab. */
export async function openKycFile(url: string): Promise<void> {
  const res = await api.get<Blob>(url, { responseType: "blob" });
  const objectUrl = URL.createObjectURL(res.data);
  window.open(objectUrl, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

/** Downloads an authenticated file (CSV etc.) — an <a href> can't send the bearer token. */
export async function downloadFile(url: string, filename: string, params?: Record<string, string | undefined>): Promise<void> {
  const res = await api.get<Blob>(url, { responseType: "blob", params });
  const objectUrl = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
}

export const b2bReportService = {
  overview: (params?: { from?: string; to?: string }) => api.get<ApiResponse<ReportOverview>>("/admin/b2b/reports/overview", { params }).then((r) => r.data),
  departures: (params?: { from?: string; to?: string; packageId?: string }) => api.get<ApiResponse<DepartureReportRow[]>>("/admin/b2b/reports/departures", { params }).then((r) => r.data),
};

// ── Phase 2 ─────────────────────────────────────────────────────────────────

export const b2bContractService = {
  list: (params?: { page?: number; perPage?: number; partnerId?: string; packageId?: string; isActive?: boolean }) =>
    api.get<ApiResponse<PaginatedResponse<AdminContract>>>("/admin/b2b/contracts", { params }).then((r) => r.data),

  create: (data: ContractInput) => api.post<ApiResponse<AdminContract>>("/admin/b2b/contracts", data).then((r) => r.data),

  update: (id: string, data: Partial<Omit<ContractInput, "partnerId" | "packageId">>) =>
    api.patch<ApiResponse<AdminContract>>(`/admin/b2b/contracts/${id}`, data).then((r) => r.data),
};

export const b2bAllotmentService = {
  list: (params?: { page?: number; perPage?: number; partnerId?: string; departureId?: string; packageId?: string }) =>
    api.get<ApiResponse<PaginatedResponse<AdminAllotment>>>("/admin/b2b/allotments", { params }).then((r) => r.data),

  upsert: (data: { partnerId: string; departureId: string; allocatedSeats: number; releaseBeforeHours: number; isActive: boolean }) =>
    api.put<ApiResponse<AdminAllotment>>("/admin/b2b/allotments", data).then((r) => r.data),

  setCapacity: (departureId: string, data: { totalSeats: number | null; cutoffHours?: number }) =>
    api.patch<ApiResponse<Departure>>(`/admin/departures/${departureId}/capacity`, data).then((r) => r.data),
};

// ── Phase 3 ─────────────────────────────────────────────────────────────────

export const b2bAdminBookingService = {
  requestChanges: (id: string, message: string) =>
    api.post<ApiResponse<AnyB2BBooking>>(`/admin/b2b/bookings/${id}/request-changes`, { message }).then((r) => r.data),

  list: (params?: { page?: number; perPage?: number; kind?: "BOOKING" | "CUSTOM"; status?: BookingStatus; paymentStatus?: PaymentStatus; overdue?: boolean; partnerId?: string; packageId?: string; departureId?: string; from?: string; to?: string; q?: string }) =>
    api.get<ApiResponse<PaginatedResponse<AnyB2BBooking>>>("/admin/b2b/bookings", { params }).then((r) => r.data),

  get: (id: string) => api.get<ApiResponse<AnyB2BBooking>>(`/admin/b2b/bookings/${id}`).then((r) => r.data),

  approve: (id: string, data: { note?: string; netPayable?: number; fundingMethod?: FundingMethod }) =>
    api.post<ApiResponse<AnyB2BBooking>>(`/admin/b2b/bookings/${id}/approve`, data).then((r) => r.data),

  reject: (id: string, reason: string) => api.post<ApiResponse<AnyB2BBooking>>(`/admin/b2b/bookings/${id}/reject`, { reason }).then((r) => r.data),

  cancel: (id: string, data: { reason: string; penaltyAmount?: number }) =>
    api.post<ApiResponse<B2BBooking>>(`/admin/b2b/bookings/${id}/cancel`, data).then((r) => r.data),

  resolveAmendment: (id: string, data: { action: "APPROVE" | "REJECT"; note?: string }) =>
    api.post<ApiResponse<B2BBooking>>(`/admin/b2b/bookings/${id}/amendment/resolve`, data).then((r) => r.data),

  partnerWallet: (partnerId: string) => api.get<ApiResponse<WalletSummary>>(`/admin/b2b/partners/${partnerId}/wallet`).then((r) => r.data),

  partnerLedger: (partnerId: string, params?: { page?: number; perPage?: number }) =>
    api.get<ApiResponse<PaginatedResponse<LedgerEntry>>>(`/admin/b2b/partners/${partnerId}/ledger`, { params }).then((r) => r.data),

  adjust: (partnerId: string, data: LedgerAdjustmentInput) =>
    api.post<ApiResponse<WalletSummary>>(`/admin/b2b/partners/${partnerId}/ledger-adjustment`, data).then((r) => r.data),
};

// ── Phase 4 ─────────────────────────────────────────────────────────────────

export interface Period { from?: string; to?: string }

export const b2bPaymentProofService = {
  list: (params?: { page?: number; perPage?: number; status?: ProofStatus; q?: string; partnerId?: string }) =>
    api.get<ApiResponse<PaginatedResponse<PaymentProof>>>("/admin/b2b/payment-proofs", { params }).then((r) => r.data),

  approve: (id: string, data: { receivedAmount?: number; note?: string }) =>
    api.post<ApiResponse<PaymentProof>>(`/admin/b2b/payment-proofs/${id}/approve`, data).then((r) => r.data),

  reject: (id: string, reason: string) =>
    api.post<ApiResponse<PaymentProof>>(`/admin/b2b/payment-proofs/${id}/reject`, { reason }).then((r) => r.data),
};

export const b2bSettlementService = {
  adminOverview: (p: Period & { page?: number; perPage?: number }) =>
    api.get<ApiResponse<PaginatedResponse<SettlementOverviewRow>>>("/admin/b2b/settlements", { params: p }).then((r) => r.data),

  adminPartner: (partnerId: string, p: Period) =>
    api.get<ApiResponse<SettlementSummary>>("/admin/b2b/settlements", { params: { ...p, partnerId } }).then((r) => r.data),

  record: (partnerId: string, data: RecordSettlementInput) =>
    api.post<ApiResponse<{ replayed: boolean; ledgerEntryId: string | null }>>(`/admin/b2b/partners/${partnerId}/settlements`, data).then((r) => r.data),
};

export const b2bSlaService = {
  adminList: (params?: { page?: number; perPage?: number; status?: SlaStatus; priority?: SlaPriority; partnerId?: string; overdue?: boolean }) =>
    api.get<ApiResponse<PaginatedResponse<SlaTicket>>>("/admin/b2b/sla-tickets", { params }).then((r) => r.data),
  adminUpdate: (id: string, data: { status?: "IN_PROGRESS" | "ESCALATED" | "RESOLVED"; priority?: SlaPriority; notes?: string; dueAt?: string }) =>
    api.patch<ApiResponse<SlaTicket>>(`/admin/b2b/sla-tickets/${id}`, data).then((r) => r.data),
};
