import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { useSafeMutation } from "@/hooks/useSafeMutation";
import { b2bAdminService, b2bKycService, b2bPackagePriceService, b2bPartnerFinanceService, b2bWalletAdminService, type GlobalLedgerParams, type WalletListParams, type PackageAgentPriceInput, type PartnerPackagePriceInput, type PartnerListParams, type PartnerDetailsInput, type PartnerUserInput } from "@/services/b2b.service";
import type { PartnerContact, PartnerDecisionInput } from "@/types/b2b";

export const useAdminPartners = (params?: PartnerListParams) =>
  useQuery({ queryKey: queryKeys.b2b.partners(params), queryFn: () => b2bAdminService.partners(params) });

export const useAdminPartner = (id: string) =>
  useQuery({ queryKey: queryKeys.b2b.partner(id), queryFn: () => b2bAdminService.partner(id), enabled: !!id });

export const useReviewKycDocument = (partnerId: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (data: { documentId: string; action: "VERIFY" | "REJECT"; notes?: string }) =>
      b2bAdminService.reviewDocument(partnerId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }),
  });
};

export const useUploadKycDocuments = (partnerId: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (items: { docType: string; file: File }[]) => b2bKycService.upload(partnerId, items),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }),
  });
};

export const useUpdateKycDocument = (partnerId: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: ({ docId, ...data }: { docId: string; docType?: string; file?: File }) => b2bKycService.update(partnerId, docId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }),
  });
};

export const usePartnerDecision = (partnerId: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (data: PartnerDecisionInput) => b2bAdminService.decide(partnerId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }),
  });
};

export const useIssuePasswordReset = () => useSafeMutation({ mutationFn: ({ partnerId, userId }: { partnerId: string; userId: string }) => b2bAdminService.issuePasswordReset(partnerId, userId) });

export const useCreatePartner = () => {
  const qc = useQueryClient();
  return useSafeMutation({ mutationFn: b2bAdminService.createPartner, onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }) });
};

// Read-only view of an agency's wallet and ledger (balance changes are made in the B2B portal).
export const usePartnerWallet = (partnerId: string) =>
  useQuery({ queryKey: queryKeys.b2b.partnerWallet(partnerId), queryFn: () => b2bPartnerFinanceService.wallet(partnerId), enabled: !!partnerId });

export const usePartnerLedger = (partnerId: string, params?: { page?: number; perPage?: number }) =>
  useQuery({ queryKey: queryKeys.b2b.partnerLedger(partnerId, params), queryFn: () => b2bPartnerFinanceService.ledger(partnerId, params), enabled: !!partnerId });

// Wallet console across all agencies (read-only).
export const useAdminWallets = (params?: WalletListParams, enabled = true) =>
  useQuery({ queryKey: queryKeys.b2b.adminWallets(params), queryFn: () => b2bWalletAdminService.list(params), placeholderData: keepPreviousData, enabled });

export const useAdminWalletTotals = () =>
  useQuery({ queryKey: queryKeys.b2b.adminWalletTotals, queryFn: b2bWalletAdminService.totals });

export const useAdminLedger = (params?: GlobalLedgerParams) =>
  useQuery({ queryKey: queryKeys.b2b.adminLedger(params), queryFn: () => b2bWalletAdminService.ledger(params), placeholderData: keepPreviousData });

export const usePartnerPackagePrices = (partnerId: string, enabled = true) =>
  useQuery({ queryKey: queryKeys.b2b.partnerPackagePrices(partnerId), queryFn: () => b2bPackagePriceService.list(partnerId), enabled: !!partnerId && enabled });

export const usePartnerEffectivePrices = (partnerId: string, enabled = true) =>
  useQuery({ queryKey: queryKeys.b2b.partnerEffectivePrices(partnerId), queryFn: () => b2bPackagePriceService.effective(partnerId), enabled: !!partnerId && enabled });

export const useSavePartnerPackagePrices = (partnerId: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (prices: PartnerPackagePriceInput[]) => b2bPackagePriceService.save(partnerId, prices),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.allPackagePrices() }),
  });
};

export const usePackageAgentPrices = (packageId: string, enabled = true) =>
  useQuery({ queryKey: queryKeys.b2b.packageAgentPrices(packageId), queryFn: () => b2bPackagePriceService.listForPackage(packageId), enabled: !!packageId && enabled });

export const useSavePackageAgentPrices = (packageId: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (prices: PackageAgentPriceInput[]) => b2bPackagePriceService.saveForPackage(packageId, prices),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.allPackagePrices() }),
  });
};

export const useUpdatePartnerDetails = (partnerId: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (data: PartnerDetailsInput) => b2bAdminService.updateDetails(partnerId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }),
  });
};

export const useUpdatePartnerUser = (partnerId: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: ({ userId, data }: { userId: string; data: PartnerUserInput }) => b2bAdminService.updateUser(partnerId, userId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }),
  });
};

export const useSavePartnerContacts = (partnerId: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (contacts: PartnerContact[]) => b2bAdminService.saveContacts(partnerId, contacts),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }),
  });
};
