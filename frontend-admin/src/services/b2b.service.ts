import api from "@/lib/axios";
import type { ApiResponse, PaginatedResponse } from "@/types/api.types";
import type {
  AdminContract,
  ContractInput,
  AdminPartnerDetail,
  AdminPartnerRow,
  B2BPartnerStatus,
  B2BTier,
  KycDocument,
  LedgerEntry,
  PartnerDecisionInput,
  WalletSummary,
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

export const b2bPartnerFinanceService = {
  wallet: (partnerId: string) => api.get<ApiResponse<WalletSummary>>(`/admin/b2b/partners/${partnerId}/wallet`).then((r) => r.data),
  ledger: (partnerId: string, params?: { page?: number; perPage?: number }) =>
    api.get<ApiResponse<PaginatedResponse<LedgerEntry>>>(`/admin/b2b/partners/${partnerId}/ledger`, { params }).then((r) => r.data),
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
