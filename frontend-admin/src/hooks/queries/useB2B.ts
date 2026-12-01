import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { useSafeMutation } from "@/hooks/useSafeMutation";
import { b2bReportService, b2bPaymentProofService, b2bSettlementService, b2bSlaService, b2bAdminBookingService, b2bAdminService, b2bAllotmentService, b2bContractService, type Period, type PartnerListParams } from "@/services/b2b.service";
import { departureService } from "@/services/departure.service";
import type { PaymentStatus, ProofStatus, RecordSettlementInput, SlaPriority, SlaStatus, B2BTier, BookingStatus, ContractInput, FundingMethod, LedgerAdjustmentInput, PartnerDecisionInput } from "@/types/b2b";

// Mutations here change wallet/holds/seats/SLA, so everything under the B2B key is refreshed afterwards.
const useBookingMutation = <V, R>(fn: (v: V) => Promise<R>) => {
  const qc = useQueryClient();
  return useSafeMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }) });
};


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

export const usePartnerDecision = (partnerId: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (data: PartnerDecisionInput) => b2bAdminService.decide(partnerId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }),
  });
};

export const useAdminTiers = () =>
  useQuery({ queryKey: queryKeys.b2b.tiers, queryFn: b2bAdminService.tiers });

export const useIssuePasswordReset = () => useSafeMutation({ mutationFn: ({ partnerId, userId }: { partnerId: string; userId: string }) => b2bAdminService.issuePasswordReset(partnerId, userId) });

export const useCreatePartner = () => {
  const qc = useQueryClient();
  return useSafeMutation({ mutationFn: b2bAdminService.createPartner, onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }) });
};

export const useCreateTier = () => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: b2bAdminService.createTier,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.tiers }),
  });
};

export const useUpdateTier = () => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: ({ id, ...data }: { id: string } & Partial<B2BTier>) => b2bAdminService.updateTier(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.tiers }),
  });
};

// ── Phase 2 ─────────────────────────────────────────────────────────────────

export const useContracts = (params?: { page?: number; perPage?: number; partnerId?: string; packageId?: string; isActive?: boolean }) =>
  useQuery({ queryKey: queryKeys.b2b.contracts(params), queryFn: () => b2bContractService.list(params) });

export const useSaveContract = () => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: ({ id, data }: { id?: string; data: ContractInput }) => {
      if (id) {
        const { partnerId: _p, packageId: _k, ...patch } = data;
        void _p; void _k;
        return b2bContractService.update(id, patch);
      }
      return b2bContractService.create(data);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [...queryKeys.b2b.all, "contracts"] }),
  });
};

export const useAllotments = (params?: { page?: number; perPage?: number; partnerId?: string; departureId?: string; packageId?: string }) =>
  useQuery({ queryKey: queryKeys.b2b.allotments(params), queryFn: () => b2bAllotmentService.list(params) });

export const useDeparturesForPackage = (packageId: string) =>
  useQuery({
    queryKey: queryKeys.b2b.departures(packageId),
    queryFn: () => departureService.getAll({ packageId, perPage: 100 }),
    enabled: !!packageId,
  });

export const useUpsertAllotment = () => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: b2bAllotmentService.upsert,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }),
  });
};

export const useSetCapacity = () => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: ({ departureId, ...data }: { departureId: string; totalSeats: number | null; cutoffHours?: number }) =>
      b2bAllotmentService.setCapacity(departureId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.b2b.all }),
  });
};

// ── Phase 3 ─────────────────────────────────────────────────────────────────

export const useAdminBookings = (params?: { page?: number; perPage?: number; kind?: "BOOKING" | "CUSTOM"; status?: BookingStatus; paymentStatus?: PaymentStatus; overdue?: boolean; partnerId?: string; packageId?: string; departureId?: string; from?: string; to?: string; q?: string }) =>
  useQuery({ queryKey: queryKeys.b2b.adminBookings(params), queryFn: () => b2bAdminBookingService.list(params) });

export const useAdminBooking = (id: string | null) =>
  useQuery({ queryKey: queryKeys.b2b.adminBooking(id ?? ""), queryFn: () => b2bAdminBookingService.get(id as string), enabled: !!id });

export const useApproveBooking = () => useBookingMutation(({ id, ...d }: { id: string; note?: string; netPayable?: number; fundingMethod?: FundingMethod }) => b2bAdminBookingService.approve(id, d));
export const useRequestChanges = () => useBookingMutation(({ id, message }: { id: string; message: string }) => b2bAdminBookingService.requestChanges(id, message));
export const useRejectBooking = () => useBookingMutation(({ id, reason }: { id: string; reason: string }) => b2bAdminBookingService.reject(id, reason));
export const useAdminCancelBooking = () => useBookingMutation(({ id, ...d }: { id: string; reason: string; penaltyAmount?: number }) => b2bAdminBookingService.cancel(id, d));
export const useResolveAmendment = () => useBookingMutation(({ id, ...d }: { id: string; action: "APPROVE" | "REJECT"; note?: string }) => b2bAdminBookingService.resolveAmendment(id, d));

export const usePartnerWallet = (partnerId: string) =>
  useQuery({ queryKey: queryKeys.b2b.partnerWallet(partnerId), queryFn: () => b2bAdminBookingService.partnerWallet(partnerId), enabled: !!partnerId });

export const usePartnerLedger = (partnerId: string, params?: { page?: number; perPage?: number }) =>
  useQuery({ queryKey: queryKeys.b2b.partnerLedger(partnerId, params), queryFn: () => b2bAdminBookingService.partnerLedger(partnerId, params), enabled: !!partnerId });

export const useLedgerAdjustment = (partnerId: string) =>
  useBookingMutation((d: LedgerAdjustmentInput) => b2bAdminBookingService.adjust(partnerId, d));

// ── Phase 4 ─────────────────────────────────────────────────────────────────

export const useAdminPaymentProofs = (params?: { page?: number; perPage?: number; status?: ProofStatus; q?: string }) =>
  useQuery({ queryKey: queryKeys.b2b.adminPaymentProofs(params), queryFn: () => b2bPaymentProofService.list(params), refetchInterval: 30_000 });
export const useApprovePaymentProof = () => useBookingMutation(({ id, ...d }: { id: string; receivedAmount?: number; note?: string }) => b2bPaymentProofService.approve(id, d));
export const useRejectPaymentProof = () => useBookingMutation(({ id, reason }: { id: string; reason: string }) => b2bPaymentProofService.reject(id, reason));

export const useB2BOverview = (params?: { from?: string; to?: string }) =>
  useQuery({ queryKey: ["b2b", "overview", params], queryFn: () => b2bReportService.overview(params), refetchInterval: 60_000 });
export const useDepartureReport = (params?: { from?: string; to?: string; packageId?: string }) =>
  useQuery({ queryKey: ["b2b", "departure-report", params], queryFn: () => b2bReportService.departures(params) });

export const useAdminSettlements = (p: Period & { page?: number; perPage?: number }) =>
  useQuery({ queryKey: queryKeys.b2b.adminSettlements(p), queryFn: () => b2bSettlementService.adminOverview(p) });

export const useAdminPartnerSettlement = (partnerId: string | null, p: Period) =>
  useQuery({ queryKey: queryKeys.b2b.adminSettlement(partnerId ?? "", p), queryFn: () => b2bSettlementService.adminPartner(partnerId as string, p), enabled: !!partnerId });

export const useRecordSettlement = (partnerId: string) =>
  useBookingMutation((d: RecordSettlementInput) => b2bSettlementService.record(partnerId, d));

export const useAdminSlaTickets = (params?: { page?: number; perPage?: number; status?: SlaStatus; priority?: SlaPriority; partnerId?: string; overdue?: boolean }) =>
  useQuery({ queryKey: queryKeys.b2b.adminSla(params), queryFn: () => b2bSlaService.adminList(params), refetchInterval: 30_000 });
export const useUpdateSlaTicket = () =>
  useBookingMutation(({ id, ...d }: { id: string; status?: "IN_PROGRESS" | "ESCALATED" | "RESOLVED"; priority?: SlaPriority; notes?: string; dueAt?: string }) => b2bSlaService.adminUpdate(id, d));
