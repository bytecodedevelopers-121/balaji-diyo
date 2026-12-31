import { HttpResponse, http } from "msw";
import { MemoryRouter } from "react-router-dom";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BookingActionDialog } from "./BookingDialogs";
import { PaymentProofsPanel } from "./PaymentProofsPanel";
import { ProofReview } from "./ProofReview";
import { PartnerMoneyStrip } from "./PartnerMoneyStrip";
import { SidebarNav } from "@/components/common/layout/sidebar/SidebarNav";
import { useAuthStore } from "@/store/auth.store";
import { makeBooking, signInWith } from "@/test/b2b-fixtures";
import { renderWithQuery } from "@/test/render";
import { server } from "@/test/server";
import type { AnyB2BBooking, BookingTraveller, PartnerSummary, PaymentProof } from "@/types/b2b";

const API = "http://localhost:5000/api/admin/b2b";
const initialAuth = useAuthStore.getInitialState();
const ok = (data: unknown) => HttpResponse.json({ status: "success", statusCode: 200, message: "Done", data });
const show = (ui: React.ReactElement, path = "/") => renderWithQuery(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);
/** Records every body posted to a URL. */
const record = (url: string) => {
  const bodies: unknown[] = [];
  server.use(http.post(`${API}${url}`, async ({ request }) => { bodies.push(await request.json()); return ok({}); }));
  return bodies;
};
const summary = (over: Partial<PartnerSummary> = {}): PartnerSummary => ({
  currency: "USD",
  finance: {
    due: { amount: "1400.00", count: 1, other: [] }, overdue: { amount: "0.00", count: 0, other: [] },
    proofsPending: { count: 0, amount: [] },
  },
  bookings: { awaitingApproval: 0, amendmentRequests: 0, nextDeparture: null },
  ...over,
});

beforeEach(() => signInWith("read:b2b_booking", "update:b2b_booking", "read:b2b_finance", "update:b2b_finance"));
afterEach(() => useAuthStore.setState(initialAuth, true));

describe("booking decisions", () => {
  it("approves a departure booking without sending a price", async () => {
    const bodies = record("/bookings/booking-1/approve");
    const onClose = vi.fn();
    show(<BookingActionDialog action="approve" booking={makeBooking()} onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Approve booking" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(bodies).toEqual([{}]);
  });

  it("can't approve while a traveller's passport is missing", () => {
    const traveller = { id: "t1", fullName: "Asha Rai", identityMissing: true } as BookingTraveller;
    show(<BookingActionDialog action="approve" booking={makeBooking({ travellers: [traveller] })} onClose={vi.fn()} />);
    expect(screen.getByText(/upload the passport for Asha Rai/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve booking" })).toBeDisabled();
  });

  it("needs an agreed price to approve a custom request, then sends it", async () => {
    const bodies = record("/bookings/booking-1/approve");
    const onClose = vi.fn();
    const custom = { ...makeBooking({ netPayable: null }), kind: "CUSTOM" } as unknown as AnyB2BBooking;
    show(<BookingActionDialog action="approve" booking={custom} onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Approve booking" }));
    expect(screen.getByText(/Enter the agreed price in USD/)).toBeInTheDocument();
    expect(bodies).toEqual([]);
    await userEvent.type(screen.getByLabelText(/Agreed net price/), "1000");
    await userEvent.click(screen.getByRole("button", { name: "Approve booking" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(bodies).toEqual([{ netPayable: 1000 }]);
  });

  it("needs a reason to cancel, and says payments are not refunded", async () => {
    const bodies = record("/bookings/booking-1/cancel");
    show(<BookingActionDialog action="cancel" booking={makeBooking({ b2bStatus: "CONFIRMED", amountPaid: "400.00", outstanding: "1000.00" })} onClose={vi.fn()} />);
    expect(screen.getByText(/400\.00 has been paid.*not refunded/)).toBeInTheDocument();
    const submit = screen.getByRole("button", { name: "Cancel booking" });
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/^Reason/), "Agency asked");
    await userEvent.click(submit);
    await waitFor(() => expect(bodies).toEqual([{ reason: "Agency asked" }]));
  });

  it("keeps the form open with the API's reason when a decision fails", async () => {
    server.use(http.post(`${API}/bookings/booking-1/approve`, () => HttpResponse.json({ status: "error", statusCode: 409, message: "Only 1 seat is left" }, { status: 409 })));
    const onClose = vi.fn();
    show(<BookingActionDialog action="approve" booking={makeBooking()} onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Approve booking" }));
    expect(await screen.findByText(/Only 1 seat is left/)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("receipt review", () => {
  const proof: PaymentProof = {
    id: "proof-1", partnerId: "agency-1", method: "BANK_TRANSFER", referenceNo: "UTR-1", amount: "500.00", currency: "USD", transferredAt: null, note: null,
    fileName: "slip.png", status: "PENDING", receivedAmount: null, reviewedAt: null, reviewNote: null, createdAt: "2026-12-01T00:00:00.000Z",
    bookingId: "booking-1", bookingRef: "BA-1455", partner: { id: "agency-1", partnerCode: "AG-1", legalName: "Himalaya Travels", tradeName: null },
  };
  beforeEach(() => server.use(
    http.get(`${API}/payment-proofs/proof-1`, () => ok(proof)),
    http.get(`${API}/payment-proofs/proof-1/receipt`, () => HttpResponse.json({ status: "error", message: "Missing" }, { status: 404 })),
    http.get(`${API}/bookings/booking-1`, () => ok(makeBooking({ b2bStatus: "CONFIRMED", paymentStatus: "PARTIALLY_PAID", amountPaid: "950.00", outstanding: "450.00" }))),
  ));

  it("can't apply more than the booking still owes, and sends a partial amount", async () => {
    const bodies = record("/payment-proofs/proof-1/approve");
    show(<ProofReview id="proof-1" onClose={vi.fn()} />);
    await screen.findByText(/more than the .*450\.00 still due/);
    const approve = screen.getByRole("button", { name: "Approve and apply to booking" });
    await userEvent.click(approve);
    expect(screen.getByText(/Approve that amount/)).toBeInTheDocument();
    expect(bodies).toEqual([]);
    const received = screen.getByLabelText(/Amount received/);
    await userEvent.clear(received);
    await userEvent.type(received, "450");
    expect(screen.getByText(/settles the booking in full/)).toBeInTheDocument();
    await userEvent.click(approve);
    await waitFor(() => expect(bodies).toEqual([{ receivedAmount: 450 }]));
  });

  it("warns when another receipt carries the same reference", async () => {
    server.use(http.get(`${API}/payment-proofs/proof-1`, () => ok({ ...proof, sameReference: [{ id: "proof-2", bookingRef: "BA-1449", method: "ESEWA", status: "APPROVED", agency: "Everest Tours" }] })));
    show(<ProofReview id="proof-1" onClose={vi.fn()} />);
    expect(await screen.findByText(/UTR-1 is also on BA-1449 \(Everest Tours, eSewa, verified\)/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve and apply to booking" })).toBeEnabled();
  });

  it("opens the receipt named in the link, and closes it", async () => {
    server.use(http.get(`${API}/payment-proofs`, () => ok({ items: [], meta: { page: 1, perPage: 20, total: 0, totalPages: 0 } })));
    show(<PaymentProofsPanel />, "/b2b/payment-proofs?receipt=proof-1");
    expect(await screen.findByText("Payment from Himalaya Travels")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByText("Payment from Himalaya Travels")).not.toBeInTheDocument());
  });

  it("is read-only without the finance permission", async () => {
    signInWith("read:b2b_finance");
    show(<ProofReview id="proof-1" onClose={vi.fn()} />);
    await screen.findByText("UTR-1");
    expect(screen.queryByRole("button", { name: /approve|reject/i })).not.toBeInTheDocument();
  });
});

describe("what each role sees", () => {
  it("leaves money out of the agency strip when the API withholds it", async () => {
    server.use(http.get(`${API}/partners/agency-1/summary`, () => ok(summary({ finance: null }))));
    show(<PartnerMoneyStrip partnerId="agency-1" onOpen={vi.fn()} />);
    expect(await screen.findByText("Next departure")).toBeInTheDocument();
    expect(screen.queryByText("Amount due")).not.toBeInTheDocument();
  });

  it("lists only the B2B pages a role can open, with the group open on a B2B page", () => {
    signInWith("read:b2b_partner", "read:b2b_booking", "read:b2b_allotment");
    show(<SidebarNav collapsed={false} />, "/b2b/bookings");
    expect(screen.getByRole("button", { name: "B2B" })).toHaveAttribute("aria-expanded", "true");
    for (const name of ["Partners", "Bookings", "Departures"]) expect(screen.getByRole("link", { name })).toBeInTheDocument();
    for (const name of ["Allotments", "Overview", "Payment receipts", "Settlements", "Audit log"]) expect(screen.queryByRole("link", { name })).not.toBeInTheDocument();
  });

  it("hides the B2B group from staff with no B2B permission", () => {
    signInWith("read:blog");
    show(<SidebarNav collapsed={false} />);
    expect(screen.queryByRole("button", { name: "B2B" })).not.toBeInTheDocument();
  });
});
