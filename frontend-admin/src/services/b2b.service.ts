import api from "@/lib/axios";
import type { ApiResponse, PaginatedResponse } from "@/types/api.types";
import type {
  AdminContract,
  ContractInput,
  AdminPartnerDetail,
  AdminPartnerRow,
  B2BPartnerStatus,
  BookingStatus,
  AnyB2BBooking,
  KycDocument,
  LedgerEntry,
  PartnerContact,
  PartnerDecisionInput,
  WalletSummary,
} from "@/types/b2b";

export interface PartnerListParams {
  page?: number;
  perPage?: number;
  status?: B2BPartnerStatus;
  q?: string;
}

export interface CreatePartnerInput {
  legalName: string; tradeName?: string; email: string; phone?: string; country: string; city?: string; address?: string; website?: string; taxOrRegNumber?: string;
  contacts?: { name: string; designation: string; phone?: string; email?: string; isPrimary?: boolean }[];
  creditLimit?: number; adminFirstName: string; adminLastName: string; adminEmail: string;
}

export const b2bAdminService = {
  saveContacts: (partnerId: string, contacts: PartnerContact[]) =>
    api.put<ApiResponse<(PartnerContact & { id: string })[]>>(`/admin/b2b/partners/${partnerId}/contacts`, {
      contacts: contacts.map((c) => ({ ...(c.id ? { id: c.id } : {}), name: c.name.trim(), designation: c.designation.trim(), phone: c.phone?.trim() || undefined, email: c.email?.trim() || undefined, isPrimary: c.isPrimary })),
    }).then((r) => r.data),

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
};

/** Fetches a KYC file with the bearer token (an <a href> can't send it) and opens it in a new tab. */
export async function openKycFile(url: string): Promise<void> {
  const res = await api.get<Blob>(url, { responseType: "blob" });
  const objectUrl = URL.createObjectURL(res.data);
  window.open(objectUrl, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

export const b2bPartnerFinanceService = {
  wallet: (partnerId: string) => api.get<ApiResponse<WalletSummary>>(`/admin/b2b/partners/${partnerId}/wallet`).then((r) => r.data),
  ledger: (partnerId: string, params?: { page?: number; perPage?: number }) =>
    api.get<ApiResponse<PaginatedResponse<LedgerEntry>>>(`/admin/b2b/partners/${partnerId}/ledger`, { params }).then((r) => r.data),
};

const multipart = { headers: { "Content-Type": "multipart/form-data" } };

export const b2bKycService = {
  upload: (partnerId: string, items: { docType: string; file: File }[]) => {
    const form = new FormData();
    items.forEach((i) => form.append("docTypes", i.docType));
    items.forEach((i) => form.append("documents", i.file));
    return api.post<ApiResponse<KycDocument[]>>(`/admin/b2b/partners/${partnerId}/kyc-documents`, form, multipart).then((r) => r.data);
  },
  update: (partnerId: string, docId: string, data: { docType?: string; file?: File }) => {
    const form = new FormData();
    if (data.docType) form.append("docType", data.docType);
    if (data.file) form.append("document", data.file);
    return api.patch<ApiResponse<KycDocument>>(`/admin/b2b/partners/${partnerId}/kyc-documents/${docId}`, form, multipart).then((r) => r.data);
  },
};

/** Per-agent NET prices for a package (the agent's own contract overrides the package's all-agents price). */
export const b2bContractService = {
  forPackage: (packageId: string) =>
    api.get<ApiResponse<PaginatedResponse<AdminContract>>>("/admin/b2b/contracts", { params: { packageId, perPage: 100 } }).then((r) => r.data),
  forPartner: (partnerId: string) =>
    api.get<ApiResponse<PaginatedResponse<AdminContract>>>("/admin/b2b/contracts", { params: { partnerId, isActive: true, perPage: 100 } }).then((r) => r.data),
  create: (data: ContractInput) => api.post<ApiResponse<AdminContract>>("/admin/b2b/contracts", data).then((r) => r.data),
  update: (id: string, data: Partial<ContractInput>) => api.patch<ApiResponse<AdminContract>>(`/admin/b2b/contracts/${id}`, data).then((r) => r.data),
};

export type PriceCurrency = "NPR" | "INR" | "USD";
export interface PartnerPackagePriceRow { packageId: string; currency: PriceCurrency; price: string; updatedAt: string }
export interface PartnerPackagePriceInput { packageId: string; currency: PriceCurrency; price: string | null }

export const b2bPackagePriceService = {
  list: (partnerId: string) =>
    api.get<ApiResponse<PartnerPackagePriceRow[]>>(`/admin/b2b/partners/${partnerId}/package-prices`).then((r) => r.data),
  save: (partnerId: string, prices: PartnerPackagePriceInput[]) =>
    api.put<ApiResponse<PartnerPackagePriceRow[]>>(`/admin/b2b/partners/${partnerId}/package-prices`, { prices }).then((r) => r.data),
};

/** Staff-side list of B2B bookings (GET /admin/b2b/bookings) — used by the dashboard's "to approve" count. */
export const b2bAdminBookingService = {
  list: (params?: { page?: number; perPage?: number; status?: BookingStatus }) =>
    api.get<ApiResponse<PaginatedResponse<AnyB2BBooking>>>("/admin/b2b/bookings", { params }).then((r) => r.data),
};
