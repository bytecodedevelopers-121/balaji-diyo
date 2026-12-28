import { useAuthStore } from "@/store/auth.store";
import type { B2BBooking } from "@/types/b2b";

export const makeBooking = (over: Partial<B2BBooking> = {}): B2BBooking => ({
  kind: "BOOKING", id: "booking-1", bookingNumber: 1455, reference: "BA-1455", b2bStatus: "PENDING_APPROVAL", b2bStatusReason: null,
  b2bPartnerId: "agency-1", b2bPartner: { id: "agency-1", partnerCode: "AG-1", legalName: "Himalaya Travels" },
  departureId: "departure-1", packageId: "package-1", package: { id: "package-1", title: "Everest Base Camp" },
  startDate: "2027-02-01T00:00:00.000Z", endDate: "2027-02-06T00:00:00.000Z", numberOfTraveller: 2, fullName: "Asha Rai", email: "asha@example.com",
  paymentOptions: "B2B_TRANSFER", totalPrice: "1700.00", currency: "USD", agentMarkup: null, commissionAmount: null, netPayable: "1400.00",
  paymentStatus: "UNPAID", amountPaid: "0.00", outstanding: "1400.00", payments: [], proofs: [], travellers: [], invoice: null, amendments: [],
  createdAt: "2026-12-01T00:00:00.000Z",
  ...over,
});

/** Signs in a staff member who holds only the given permissions. */
export const signInWith = (...permissions: string[]) => useAuthStore.setState({
  isLoading: false, isAuthenticated: true, user: { userId: "staff-1", email: "staff@example.com", role: "Staff", isSuperAdmin: false, permissions },
});
