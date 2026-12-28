import api from "@/lib/axios";
import { openPrivateFile } from "@/lib/openFile";
import type { ApiResponse, PaginatedResponse } from "@/types/api.types";
import type {
  AdminPartnerDetail,
  AdminPartnerRow,
  B2BPartnerStatus,
  KycDocument,
  PartnerContact,
  PartnerDecisionInput,
} from "@/types/b2b";

/** Login details for a new agency admin. `temporaryPassword` is present only when the welcome email could not be sent. */
export interface PartnerLoginCredentials {
  loginEmail: string;
  loginUrl: string;
  expiresAt: string;
  emailed: boolean;
  temporaryPassword?: string;
}

export interface PartnerListParams {
  page?: number;
  perPage?: number;
  status?: B2BPartnerStatus;
  q?: string;
}

export interface CreatePartnerInput {
  legalName: string; tradeName?: string; email: string; phone?: string; country: string; city?: string; address?: string; website?: string; taxOrRegNumber?: string;
  contacts?: { name: string; designation: string; phone?: string; email?: string; isPrimary?: boolean }[];
  currency?: PriceCurrency; adminFirstName: string; adminLastName: string; adminEmail: string;
}

export const b2bAdminService = {
  saveContacts: (partnerId: string, contacts: PartnerContact[]) =>
    api.put<ApiResponse<(PartnerContact & { id: string })[]>>(`/admin/b2b/partners/${partnerId}/contacts`, {
      contacts: contacts.map((c) => ({ ...(c.id ? { id: c.id } : {}), name: c.name.trim(), designation: c.designation.trim(), phone: c.phone?.trim() || undefined, email: c.email?.trim() || undefined, isPrimary: c.isPrimary })),
    }).then((r) => r.data),

  issuePasswordReset: (partnerId: string, userId: string) =>
    api.post<ApiResponse<{ setupLink: string; email: string; expiresAt: string }>>(`/admin/b2b/partners/${partnerId}/users/${userId}/reset-password`).then((r) => r.data),

  createPartner: (data: CreatePartnerInput) =>
    api.post<ApiResponse<{ partner: { id: string; partnerCode: string; legalName: string }; user: { email: string }; credentials: PartnerLoginCredentials }>>("/admin/b2b/partners", data).then((r) => r.data),

  partners: (params?: PartnerListParams) =>
    api.get<ApiResponse<PaginatedResponse<AdminPartnerRow>>>("/admin/b2b/partners", { params }).then((r) => r.data),

  partner: (id: string) => api.get<ApiResponse<AdminPartnerDetail>>(`/admin/b2b/partners/${id}`).then((r) => r.data),

  reviewDocument: (partnerId: string, data: { documentId: string; action: "VERIFY" | "REJECT"; notes?: string }) =>
    api.patch<ApiResponse<KycDocument>>(`/admin/b2b/partners/${partnerId}/kyc`, data).then((r) => r.data),

  updateDetails: (partnerId: string, data: PartnerDetailsInput) =>
    api.patch<ApiResponse<AdminPartnerDetail>>(`/admin/b2b/partners/${partnerId}`, data).then((r) => r.data),
  updateUser: (partnerId: string, userId: string, data: PartnerUserInput) =>
    api.patch<ApiResponse<unknown>>(`/admin/b2b/partners/${partnerId}/users/${userId}`, data).then((r) => r.data),
  decide: (partnerId: string, data: PartnerDecisionInput) =>
    api.patch<ApiResponse<AdminPartnerDetail>>(`/admin/b2b/partners/${partnerId}/decision`, data).then((r) => r.data),
};

/** Opens a KYC file in a new tab. */
export const openKycFile = openPrivateFile;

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

/** Currencies an agency's USD price is shown in. Only USD is ever entered; NPR / INR are converted at the live NRB rate. */
export type PriceCurrency = "NPR" | "INR" | "USD";
/** Live NRB rates the USD agency prices are converted at (null when the bank's rates are unavailable). */
export interface FxRates { base: "USD"; rates: { NPR: number; INR: number }; publishedOn: string; fetchedAt: string; source: "NRB" }
export interface ConvertedPrice { currency: "NPR" | "INR"; price: string; rate: string }
/** Agency details staff can correct. A blank optional field ("") clears it. */
export interface PartnerDetailsInput {
  legalName?: string; tradeName?: string; email?: string; phone?: string; country?: string; city?: string; address?: string; website?: string; taxOrRegNumber?: string;
}
export interface PartnerUserInput { email?: string; firstName?: string; lastName?: string }
/** The rate an agency gets for a package, resolved by the server exactly as its portal shows it. */
export interface PartnerEffectivePrice {
  packageId: string;
  title: string;
  settlementCurrency: string;
  rate: { rateSource: string; rateType: string; currency: string; unitPrice: string; agentUnitPriceUsd: string | null; exchangeRate: string | null; eligible: boolean; reasons: { code: string; message: string }[] };
}
export interface PartnerPackagePriceRow { packageId: string; priceUsd: string; updatedAt: string; converted: ConvertedPrice[] }
/** priceUsd null clears the agency's price for that package. */
export interface PartnerPackagePriceInput { packageId: string; priceUsd: string | null }
export interface AgentPriceList<T> { items: T[]; fx: FxRates | null }

export const b2bPackagePriceService = {
  list: (partnerId: string) =>
    api.get<ApiResponse<AgentPriceList<PartnerPackagePriceRow>>>(`/admin/b2b/partners/${partnerId}/package-prices`).then((r) => r.data),
  effective: (partnerId: string) =>
    api.get<ApiResponse<PartnerEffectivePrice[]>>(`/admin/b2b/partners/${partnerId}/effective-prices`).then((r) => r.data),
  save: (partnerId: string, prices: PartnerPackagePriceInput[]) =>
    api.put<ApiResponse<AgentPriceList<PartnerPackagePriceRow>>>(`/admin/b2b/partners/${partnerId}/package-prices`, { prices }).then((r) => r.data),
  listForPackage: (packageId: string) =>
    api.get<ApiResponse<AgentPriceList<PackageAgentPriceRow>>>(`/admin/b2b/packages/${packageId}/agent-prices`).then((r) => r.data),
  saveForPackage: (packageId: string, prices: PackageAgentPriceInput[]) =>
    api.put<ApiResponse<AgentPriceList<PackageAgentPriceRow>>>(`/admin/b2b/packages/${packageId}/agent-prices`, { prices }).then((r) => r.data),
};
export interface PackageAgentPriceRow {
  partnerId: string; priceUsd: string; updatedAt: string; converted: ConvertedPrice[];
  partner: { partnerCode: string; legalName: string; currency: string };
}
export interface PackageAgentPriceInput { partnerId: string; priceUsd: string | null }
