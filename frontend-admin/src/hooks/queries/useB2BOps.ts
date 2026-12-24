import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { useSafeMutation } from "@/hooks/useSafeMutation";
import { usePermission } from "@/hooks/usePermission";
import {
  b2bBookingOps, b2bFinanceOps, b2bInventoryOps, b2bLookups, b2bProofOps, b2bReportOps,
  type AuditLogParams, type BookingListParams, type PartnerLedgerParams, type Period, type ProofListParams, type TravelBoardParams,
} from "@/services/b2b-ops.service";

/** Agencies and colleagues change this data all day, so it goes stale far sooner than the app's 10-minute default. */
const live = { staleTime: 15_000, refetchOnWindowFocus: true } as const;
const keep = { ...live, placeholderData: keepPreviousData } as const;

/** A staff write. Money, seats and queues all move together, so every B2B query is refreshed, and the dashboard's counts too. */
export function useB2BAction<TVars, TData = unknown>(mutationFn: (vars: TVars) => Promise<TData>) {
  const qc = useQueryClient();
  return useSafeMutation<TData, Error, TVars>({
    mutationFn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.b2b.all });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

// ── Bookings ──
export const useB2BBookings = (params: BookingListParams) =>
  useQuery({ queryKey: queryKeys.b2b.adminBookings(params), queryFn: () => b2bBookingOps.list(params), ...keep });

export const useB2BBooking = (id: string | null | undefined) =>
  useQuery({ queryKey: queryKeys.b2b.adminBooking(id ?? ""), queryFn: () => b2bBookingOps.one(id as string), enabled: !!id, ...live });

export interface BookingQueueCounts { approvals: number; customApprovals: number; changes: number; amendments: number }
/** Sizes of the work queues, refreshed every minute while the page is open. */
export const useBookingQueueCounts = (partnerId?: string) =>
  useQuery({
    queryKey: queryKeys.b2b.bookingQueues(partnerId),
    refetchInterval: 60_000,
    ...live,
    queryFn: async (): Promise<BookingQueueCounts> => {
      const [approvals, customApprovals, changes, amendments] = await Promise.all([
        b2bBookingOps.count({ partnerId, kind: "BOOKING", status: "PENDING_APPROVAL" }),
        b2bBookingOps.count({ partnerId, kind: "CUSTOM", status: "PENDING_APPROVAL" }),
        b2bBookingOps.count({ partnerId, kind: "BOOKING", status: "CHANGES_REQUESTED" }),
        b2bBookingOps.count({ partnerId, kind: "BOOKING", status: "AMENDMENT_REQUESTED" }),
      ]);
      return { approvals, customApprovals, changes, amendments };
    },
  });

// ── Payments and money ──
export const usePaymentProofs = (params: ProofListParams) =>
  useQuery({ queryKey: queryKeys.b2b.adminPaymentProofs(params), queryFn: () => b2bProofOps.list(params), ...keep });
export const usePaymentProof = (id: string) =>
  useQuery({ queryKey: queryKeys.b2b.paymentProof(id), queryFn: () => b2bProofOps.one(id), ...live });
/** The receipt file itself never changes, so it is fetched once per review. */
export const useReceiptFile = (id: string) =>
  useQuery({ queryKey: queryKeys.b2b.receipt(id), queryFn: () => b2bProofOps.receipt(id), staleTime: Infinity, gcTime: 0, retry: false });

export const usePartnerSummary = (partnerId: string, enabled = true) =>
  useQuery({ queryKey: queryKeys.b2b.partnerSummary(partnerId), queryFn: () => b2bFinanceOps.partnerSummary(partnerId), enabled: enabled && !!partnerId, ...live });
export const usePartnerLedgerEntries = (partnerId: string, params: PartnerLedgerParams) =>
  useQuery({ queryKey: queryKeys.b2b.partnerLedger(partnerId, params), queryFn: () => b2bFinanceOps.ledger(partnerId, params), ...keep });
export const useSettlements = (params: Period & { page?: number; perPage?: number }, enabled = true) =>
  useQuery({ queryKey: queryKeys.b2b.adminSettlements(params), queryFn: () => b2bFinanceOps.settlements(params), enabled, ...keep });
export const usePartnerStatement = (partnerId: string, params: Period, enabled = true) =>
  useQuery({ queryKey: queryKeys.b2b.adminSettlement(partnerId, params), queryFn: () => b2bFinanceOps.statement(partnerId, params), enabled, ...live });

// ── Reports ──
export const useReportOverview = (params: Period, enabled = true) =>
  useQuery({ queryKey: queryKeys.b2b.reportOverview(params), queryFn: () => b2bReportOps.overview(params), enabled, ...keep });
export const useDepartureReport = (params: Period & { packageId?: string }, enabled = true) =>
  useQuery({ queryKey: queryKeys.b2b.reportDepartures(params), queryFn: () => b2bReportOps.departures(params), enabled, ...keep });
export const useTravelBoardAgencies = (params: TravelBoardParams) =>
  useQuery({ queryKey: queryKeys.b2b.travelBoard("agencies", params), queryFn: () => b2bReportOps.boardAgencies(params), ...keep });
export const useTravelBoardBookings = (partnerId: string | undefined, params: Omit<TravelBoardParams, "partnerId">) =>
  useQuery({ queryKey: queryKeys.b2b.travelBoard("bookings", { partnerId, ...params }), queryFn: () => b2bReportOps.boardBookings(partnerId as string, params), enabled: !!partnerId, ...live });
export const useTravelBoardDestinations = () =>
  useQuery({ queryKey: queryKeys.b2b.travelBoard("destinations"), queryFn: b2bReportOps.boardDestinations, staleTime: 300_000 });
export const useB2BAuditLog = (params: AuditLogParams, enabled = true) =>
  useQuery({ queryKey: queryKeys.b2b.auditLog(params), queryFn: () => b2bReportOps.auditLog(params), enabled, ...keep });

// ── Seats ──
export const useAllotments = (params: { packageId?: string; partnerId?: string; page?: number; perPage?: number }) =>
  useQuery({ queryKey: queryKeys.b2b.allotments(params), queryFn: () => b2bInventoryOps.allotments(params), ...keep });

// ── Pickers ──
const LOOKUP = { staleTime: 300_000 } as const;
/** Empty for staff who can't read agencies; the agency filter hides itself then. */
export const usePartnerOptions = (enabled = true) => {
  const allowed = usePermission("read:b2b_partner");
  return useQuery({
    queryKey: queryKeys.b2b.lookup("partners"), queryFn: b2bLookups.partners, enabled: enabled && allowed, ...LOOKUP,
    select: (rows) => rows.map((p) => ({ value: p.id, label: `${p.legalName} (${p.partnerCode})`, active: p.status === "ACTIVE" })),
  });
};
export const usePackageOptions = (enabled = true) =>
  useQuery({ queryKey: queryKeys.b2b.lookup("packages"), queryFn: b2bLookups.packages, enabled, ...LOOKUP, select: (rows) => rows.map((p) => ({ value: p.id, label: p.title })) });
export const usePackageDepartures = (packageId: string | undefined) =>
  useQuery({ queryKey: queryKeys.b2b.lookup("departures", packageId), queryFn: () => b2bLookups.departures(packageId as string), enabled: !!packageId, ...live });
export const useDepartureById = (id: string) =>
  useQuery({ queryKey: queryKeys.b2b.lookup("departure", id), queryFn: () => b2bLookups.departure(id), ...live });
