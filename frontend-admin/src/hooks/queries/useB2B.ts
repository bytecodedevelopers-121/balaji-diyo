import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { useSafeMutation } from "@/hooks/useSafeMutation";
import { b2bAdminService, b2bContractService, b2bKycService, b2bPackagePriceService, b2bPartnerFinanceService, type PartnerPackagePriceInput, type PartnerListParams } from "@/services/b2b.service";
import type { ContractInput, PartnerContact, PartnerDecisionInput } from "@/types/b2b";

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

export const usePackageContracts = (packageId: string) =>
  useQuery({ queryKey: queryKeys.b2b.contracts({ packageId }), queryFn: () => b2bContractService.forPackage(packageId), enabled: !!packageId });

export const usePartnerContracts = (partnerId: string) =>
  useQuery({ queryKey: queryKeys.b2b.contracts({ partnerId, active: true }), queryFn: () => b2bContractService.forPartner(partnerId), enabled: !!partnerId });

export const useCreateContract = () => {
  const qc = useQueryClient();
  return useSafeMutation({ mutationFn: b2bContractService.create, onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }) });
};

export const useUpdateContract = () => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: ({ id, ...data }: { id: string } & Partial<ContractInput>) => b2bContractService.update(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }),
  });
};

export const usePartnerPackagePrices = (partnerId: string, enabled = true) =>
  useQuery({ queryKey: queryKeys.b2b.partnerPackagePrices(partnerId), queryFn: () => b2bPackagePriceService.list(partnerId), enabled: !!partnerId && enabled });

export const useSavePartnerPackagePrices = (partnerId: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (prices: PartnerPackagePriceInput[]) => b2bPackagePriceService.save(partnerId, prices),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.partnerPackagePrices(partnerId) }),
  });
};

export const useSavePartnerContacts = (partnerId: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (contacts: PartnerContact[]) => b2bAdminService.saveContacts(partnerId, contacts),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }),
  });
};
