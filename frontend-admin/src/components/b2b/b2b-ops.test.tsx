import { HttpResponse, http } from "msw";
import { MemoryRouter } from "react-router-dom";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BookingActionDialog } from "./BookingDialogs";
import { ProofReview } from "./ProofReview";
import { WalletAdjustDialog } from "./WalletAdjustDialog";
import { PartnerMoneyStrip } from "./PartnerMoneyStrip";
import { SidebarNav } from "@/components/common/layout/sidebar/SidebarNav";
import { useAuthStore } from "@/store/auth.store";
import { makeBooking, signInWith } from "@/test/b2b-fixtures";
import { renderWithQuery } from "@/test/render";
import { server } from "@/test/server";
import type { AnyB2BBooking, PartnerSummary, PaymentProof } from "@/types/b2b";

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
    walletBalance: "1000.00",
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

  it("won't approve a custom request the wallet can't cover, then sends the agreed price", async () => {
    const bodies = record("/bookings/booking-1/approve");
    server.use(http.get(`${API}/partners/agency-1/summary`, () => ok(summary())));
    const onClose = vi.fn();
    const custom = { ...makeBooking({ netPayable: null }), kind: "CUSTOM" } as unknown as AnyB2BBooking;
    show(<BookingActionDialog action="approve" booking={custom} onClose={onClose} />);
    await screen.findByText(/It holds .*1,000\.00/);
    const price = screen.getByLabelText(/Agreed net price/);
    await userEvent.type(price, "1000.01");
    await userEvent.click(screen.getByRole("button", { name: "Approve booking" }));
    expect(screen.getByText(/wallet holds only/)).toBeInTheDocument();
    expect(bodies).toEqual([]);

    await userEvent.clear(price);
    expect(screen.queryByText(/wallet holds only/)).not.toBeInTheDocument();
    await userEvent.type(price, "1000");
    await userEvent.click(screen.getByRole("button", { name: "Approve booking" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(bodies).toEqual([{ netPayable: 1000, fundingMethod: "WALLET" }]);
  });

  it("caps the cancellation penalty at what was paid, and tells 0 apart from blank", async () => {
    const bodies = record("/bookings/booking-1/cancel");
    show(<BookingActionDialog action="cancel" booking={makeBooking({ b2bStatus: "CONFIRMED", amountPaid: "400.00", outstanding: "1000.00" })} onClose={vi.fn()} />);
    const submit = screen.getByRole("button", { name: "Cancel booking" });
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/^Reason/), "Agency asked");
    const penalty = screen.getByLabelText(/^Penalty/);
    await userEvent.type(penalty, "400.01");
    await userEvent.click(submit);
    expect(screen.getByText(/can't be more than/)).toBeInTheDocument();
    expect(bodies).toEqual([]);
    await userEvent.clear(penalty);
    await userEvent.type(penalty, "0");
    await userEvent.click(submit);
    await waitFor(() => expect(bodies).toEqual([{ reason: "Agency asked", penaltyAmount: 0 }]));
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

  it("is read-only without the finance permission", async () => {
    signInWith("read:b2b_finance");
    show(<ProofReview id="proof-1" onClose={vi.fn()} />);
    await screen.findByText("UTR-1");
    expect(screen.queryByRole("button", { name: /approve|reject/i })).not.toBeInTheDocument();
  });
});

describe("wallet adjustment", () => {
  const partner = { id: "agency-1", legalName: "Himalaya Travels", currency: "USD" };

  it("refuses to overdraw", async () => {
    const bodies = record("/partners/agency-1/settlements");
    show(<WalletAdjustDialog partner={partner} balance="100.00" onClose={vi.fn()} />);
    await userEvent.selectOptions(screen.getByLabelText("Entry"), "DEBIT");
    await userEvent.type(screen.getByLabelText(/^Amount/), "100.01");
    await userEvent.type(screen.getByLabelText(/^Description/), "Correction");
    await userEvent.click(screen.getByRole("button", { name: "Post entry" }));
    expect(screen.getByText(/The wallet holds only/)).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it("retries with the same reference, so money can't be posted twice", async () => {
    const refs: string[] = [];
    server.use(http.post(`${API}/partners/agency-1/settlements`, async ({ request }) => {
      refs.push(((await request.json()) as { settlementRef: string }).settlementRef);
      return refs.length === 1 ? HttpResponse.json({ status: "error", message: "Try again" }, { status: 500 }) : ok({ replayed: false });
    }));
    const onClose = vi.fn();
    show(<WalletAdjustDialog partner={partner} balance="100.00" onClose={onClose} />);
    await userEvent.type(screen.getByLabelText(/^Amount/), "50");
    await userEvent.type(screen.getByLabelText(/^Description/), "Bank transfer");
    const post = screen.getByRole("button", { name: "Post entry" });
    await userEvent.click(post);
    await waitFor(() => expect(refs).toHaveLength(1));
    await waitFor(() => expect(post).toBeEnabled());
    await userEvent.click(post);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(refs[1]).toBe(refs[0]);
  });
});

describe("what each role sees", () => {
  it("leaves money out of the agency strip when the API withholds it", async () => {
    server.use(http.get(`${API}/partners/agency-1/summary`, () => ok(summary({ finance: null }))));
    show(<PartnerMoneyStrip partnerId="agency-1" onOpen={vi.fn()} />);
    expect(await screen.findByText("Next departure")).toBeInTheDocument();
    expect(screen.queryByText("Wallet balance")).not.toBeInTheDocument();
  });

  it("lists only the B2B pages a role can open, with the group open on a B2B page", () => {
    signInWith("read:b2b_partner", "read:b2b_booking", "read:b2b_allotment");
    show(<SidebarNav collapsed={false} />, "/b2b/bookings");
    expect(screen.getByRole("button", { name: "B2B" })).toHaveAttribute("aria-expanded", "true");
    for (const name of ["Partners", "Bookings", "Departures"]) expect(screen.getByRole("link", { name })).toBeInTheDocument();
    for (const name of ["Allotments", "Overview", "Wallets", "Payment receipts", "Settlements", "Audit log"]) expect(screen.queryByRole("link", { name })).not.toBeInTheDocument();
  });

  it("hides the B2B group from staff with no B2B permission", () => {
    signInWith("read:blog");
    show(<SidebarNav collapsed={false} />);
    expect(screen.queryByRole("button", { name: "B2B" })).not.toBeInTheDocument();
  });
});
