import api from "@/lib/axios";
import { getPrivateBlob } from "@/lib/openFile";
import type { ApiResponse, PaginatedResponse } from "@/types/api.types";
import type { Departure } from "@/types/departure";
import type {
  AdminAllotment, AdminPartnerRow, AnyB2BBooking, B2BAuditEntry, BookingStatus, DepartureReportRow, LedgerEntry, LedgerEntryType, PartnerSummary, PaymentProof,
  PaymentStatus, ProofStatus, RecordSettlementInput, ReportOverview, SettlementOverviewRow, SettlementSummary, TravelBoardAgency, TravelBoardBooking,
} from "@/types/b2b";

/** Day-to-day B2B operations for staff (all under /admin/b2b). Partner onboarding, prices and wallets live in b2b.service. */

export type BookingKind = "BOOKING" | "CUSTOM";
export interface BookingListParams {
  page?: number; perPage?: number; kind?: BookingKind; status?: BookingStatus; paymentStatus?: PaymentStatus; due?: boolean;
  partnerId?: string; packageId?: string; departureId?: string; from?: string; to?: string; q?: string;
}
export interface ProofListParams { page?: number; perPage?: number; status?: ProofStatus; q?: string; partnerId?: string }
export interface Period { from?: string; to?: string }
export interface PartnerLedgerParams extends Period { page?: number; perPage?: number; entryType?: LedgerEntryType }
export interface AuditLogParams extends Period { page?: number; perPage?: number; action?: string; partnerId?: string }
export interface TravelBoardParams extends Period { destinationId?: string; packageId?: string; partnerId?: string; includePast?: boolean; page?: number; perPage?: number }
export interface AllotmentInput { partnerId: string; departureId: string; allocatedSeats: number; releaseBeforeHours: number; isActive: boolean }

const BASE = "/admin/b2b";
const get = <T>(url: string, params?: object) => api.get<ApiResponse<T>>(url, { params }).then((r) => r.data.data);
const post = <T>(url: string, body: object) => api.post<ApiResponse<T>>(url, body).then((r) => r.data.data);

/** Every row of a paginated lookup, so a picker never silently misses the entries after the first 100. */
async function all<T>(url: string, params?: object): Promise<T[]> {
  const first = await get<PaginatedResponse<T>>(url, { ...params, page: 1, perPage: 100 });
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, first.meta.totalPages - 1) }, (_, i) => get<PaginatedResponse<T>>(url, { ...params, page: i + 2, perPage: 100 })),
  );
  return [first, ...rest].flatMap((p) => p.items);
}

export const b2bBookingOps = {
  list: (params: BookingListParams) => get<PaginatedResponse<AnyB2BBooking>>(`${BASE}/bookings`, params),
  count: (params: BookingListParams) => get<PaginatedResponse<AnyB2BBooking>>(`${BASE}/bookings`, { ...params, page: 1, perPage: 1 }).then((r) => r.meta.total),
  one: (id: string) => get<AnyB2BBooking>(`${BASE}/bookings/${id}`),
  approve: (id: string, body: { note?: string; netPayable?: number; fundingMethod?: "WALLET" }) => post<unknown>(`${BASE}/bookings/${id}/approve`, body),
  requestChanges: (id: string, message: string) => post<unknown>(`${BASE}/bookings/${id}/request-changes`, { message }),
  reject: (id: string, reason: string) => post<unknown>(`${BASE}/bookings/${id}/reject`, { reason }),
  cancel: (id: string, body: { reason: string; penaltyAmount?: number }) => post<unknown>(`${BASE}/bookings/${id}/cancel`, body),
  resolveAmendment: (id: string, body: { action: "APPROVE" | "REJECT"; note?: string }) => post<unknown>(`${BASE}/bookings/${id}/amendment/resolve`, body),
  travellerDocUrl: (id: string, travellerId: string, docId: string) => `${BASE}/bookings/${id}/travellers/${travellerId}/documents/${docId}/file`,
  exportUrl: `${BASE}/reports/bookings.csv`,
};

export const b2bProofOps = {
  list: (params: ProofListParams) => get<PaginatedResponse<PaymentProof>>(`${BASE}/payment-proofs`, params),
  one: (id: string) => get<PaymentProof>(`${BASE}/payment-proofs/${id}`),
  approve: (id: string, body: { receivedAmount?: number; note?: string }) => post<unknown>(`${BASE}/payment-proofs/${id}/approve`, body),
  reject: (id: string, reason: string) => post<unknown>(`${BASE}/payment-proofs/${id}/reject`, { reason }),
  receiptUrl: (id: string) => `${BASE}/payment-proofs/${id}/receipt`,
  receipt: (id: string) => getPrivateBlob(`${BASE}/payment-proofs/${id}/receipt`).then((r) => r.data),
};

export const b2bFinanceOps = {
  partnerSummary: (partnerId: string) => get<PartnerSummary>(`${BASE}/partners/${partnerId}/summary`),
  // This endpoint takes timestamps, so "to" is sent as the end of that day.
  ledger: (partnerId: string, { to, ...params }: PartnerLedgerParams) =>
    get<PaginatedResponse<LedgerEntry>>(`${BASE}/partners/${partnerId}/ledger`, { ...params, ...(to ? { to: `${to}T23:59:59.999Z` } : {}) }),
  record: (partnerId: string, body: RecordSettlementInput) => post<{ replayed: boolean }>(`${BASE}/partners/${partnerId}/settlements`, body),
  settlements: (params: Period & { page?: number; perPage?: number }) => get<PaginatedResponse<SettlementOverviewRow>>(`${BASE}/settlements`, params),
  statement: (partnerId: string, params: Period) => get<SettlementSummary>(`${BASE}/settlements`, { ...params, partnerId }),
  statementExportUrl: (partnerId: string) => `${BASE}/partners/${partnerId}/settlements/export`,
};

export const b2bReportOps = {
  overview: (params: Period) => get<ReportOverview>(`${BASE}/reports/overview`, params),
  departures: (params: Period & { packageId?: string }) => get<DepartureReportRow[]>(`${BASE}/reports/departures`, params),
  manifestUrl: (departureId: string) => `${BASE}/reports/departures/${departureId}/manifest.csv`,
  boardAgencies: (params: TravelBoardParams) => get<PaginatedResponse<TravelBoardAgency>>(`${BASE}/booking-dashboard/agencies`, params),
  boardBookings: (partnerId: string, params: Omit<TravelBoardParams, "partnerId">) =>
    get<PaginatedResponse<TravelBoardBooking> & { partner: { id: string; partnerCode: string; legalName: string } }>(`${BASE}/booking-dashboard/agencies/${partnerId}/bookings`, params),
  boardDestinations: () => get<{ id: string; title: string }[]>(`${BASE}/booking-dashboard/destinations`),
  auditLog: (params: AuditLogParams) => get<PaginatedResponse<B2BAuditEntry>>(`${BASE}/audit-log`, params),
  auditExportUrl: `${BASE}/audit-log/export`,
};

export const b2bInventoryOps = {
  allotments: (params: { packageId?: string; partnerId?: string; page?: number; perPage?: number }) => get<PaginatedResponse<AdminAllotment>>(`${BASE}/allotments`, params),
  saveAllotment: (body: AllotmentInput) => api.put<ApiResponse<AdminAllotment>>(`${BASE}/allotments`, body).then((r) => r.data.data),
  setCapacity: (departureId: string, body: { totalSeats: number | null; cutoffHours: number }) =>
    api.patch<ApiResponse<Departure>>(`/admin/departures/${departureId}/capacity`, body).then((r) => r.data.data),
};

export const b2bLookups = {
  partners: () => all<AdminPartnerRow>(`${BASE}/partners`),
  packages: () => all<{ id: string; title: string }>("/packages"),
  departures: (packageId: string) => all<Departure>("/departures", { packageId }),
  departure: (id: string) => get<Departure>(`/departures/${id}`),
};
