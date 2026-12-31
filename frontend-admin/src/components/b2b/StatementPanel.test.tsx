import { HttpResponse, http } from "msw";
import { MemoryRouter } from "react-router-dom";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StatementPanel } from "./StatementPanel";
import { useAuthStore } from "@/store/auth.store";
import { signInWith } from "@/test/b2b-fixtures";
import { renderWithQuery } from "@/test/render";
import { server } from "@/test/server";
import type { AccountStatement, StatementReceipt } from "@/types/b2b";

const initialAuth = useAuthStore.getInitialState();
const receipt = (over: Partial<StatementReceipt>): StatementReceipt => ({
  id: "r1", bookingId: "b1", bookingRef: "BA-1450", receiptNo: null, method: "ESEWA", referenceNo: "REF-OK", amount: "400", receivedAmount: null, currency: "NPR",
  transferredAt: null, createdAt: "2026-12-05T10:00:00.000Z", status: "PENDING", reviewedAt: null, reviewNote: null, reviewedBy: null, ...over,
});
const statement: AccountStatement = {
  partner: { id: "p1", partnerCode: "AG-1", legalName: "Himal <b>Travels</b>" }, period: { from: "2026-12-01T00:00:00.000Z", to: "2026-12-28T23:59:59.999Z" },
  generatedAt: "2026-12-28T10:00:00.000Z", currency: "NPR", due: { amount: "1100", count: 1, other: [] },
  accounts: [{
    currency: "NPR", opening: "500", charged: "1000", adjustments: "0", received: "400", closing: "1100", creditHeld: "30", retained: "0",
    entries: [
      { id: "e1", date: "2026-12-03T10:00:00.000Z", type: "BOOKING", bookingId: "b1", bookingRef: "BA-1450", receiptNo: null, details: "Booking approved: Kailash", charge: "1000", credit: "0", balance: "1500" },
      { id: "e2", date: "2026-12-05T10:00:00.000Z", type: "PAYMENT", bookingId: "b1", bookingRef: "BA-1450", receiptNo: "RCT-88", details: "Payment received", charge: "0", credit: "400", balance: "1100" },
    ],
  }],
  receipts: [
    receipt({ status: "APPROVED", receivedAmount: "400", receiptNo: "RCT-88" }),
    receipt({ id: "r2", referenceNo: "REF-BAD", status: "REJECTED", reviewNote: "Not in the bank", reviewedAt: "2026-12-06T10:00:00.000Z", reviewedBy: "Asha R" }),
  ],
};

beforeEach(() => {
  signInWith("read:b2b_finance");
  server.use(http.get("http://localhost:5000/api/admin/b2b/settlements", () => HttpResponse.json({ status: "success", statusCode: 200, message: "Done", data: statement })));
  renderWithQuery(<MemoryRouter><StatementPanel partner={{ id: "p1", partnerCode: "AG-1" }} /></MemoryRouter>);
});
afterEach(() => { useAuthStore.setState(initialAuth, true); vi.restoreAllMocks(); });

it("lists each entry with a running balance and held credit", async () => {
  const table = await screen.findByRole("table", { name: "Account activity NPR" });
  const rows = within(table).getAllByRole("row");
  expect(rows).toHaveLength(3);
  expect(rows[0]).toHaveTextContent(/Due balance.*Amount received.*Balance/);
  expect(rows[2]).toHaveTextContent(/Payment received.*RCT-88.*400\.00.*1,100\.00/);
  expect(screen.getByText(/not deducted from other bookings/)).toBeInTheDocument();
});

it("filters receipts by outcome and shows why one was rejected", async () => {
  const table = await screen.findByRole("table", { name: "Payment receipts" });
  expect(within(table).getAllByRole("row")).toHaveLength(3);
  await userEvent.selectOptions(screen.getByRole("combobox", { name: /Status/ }), "REJECTED");
  const rows = within(screen.getByRole("table", { name: "Payment receipts" })).getAllByRole("row");
  expect(rows).toHaveLength(2);
  expect(rows[1]).toHaveTextContent(/REF-BAD.*Not in the bank.*Asha R/);
});

it("prints every line in the account currency, with names escaped", async () => {
  const write = vi.fn();
  vi.spyOn(window, "open").mockReturnValue({ document: { write, close: vi.fn() } } as unknown as Window);
  await screen.findByRole("table", { name: "Account activity NPR" });
  await userEvent.click(screen.getByRole("button", { name: "Print / save as PDF" }));
  const html = write.mock.calls[0][0] as string;
  expect(html).toContain("Himal &lt;b&gt;Travels");
  expect(html).toMatch(/NPR.1,100\.00/);
  expect(html).toContain("Not in the bank");
});
