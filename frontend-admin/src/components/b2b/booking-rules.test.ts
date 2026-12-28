import { describe, expect, it } from "vitest";
import { allowedActions } from "./booking-actions";
import { bookingBalance, paymentHistory } from "./booking-money";
import { formatTotals, parseAmount, periodProblem, toCents } from "./b2b-helpers";
import { makeBooking } from "@/test/b2b-fixtures";
import type { AnyB2BBooking, BookingStatus } from "@/types/b2b";

describe("booking actions by status", () => {
  it.each<[BookingStatus, string[], string[]]>([
    ["PENDING_APPROVAL", ["approve", "changes", "reject"], ["approve", "reject"]],
    ["CHANGES_REQUESTED", ["reject"], ["reject"]],
    ["CONFIRMED", ["cancel"], []],
    ["AMENDMENT_REQUESTED", ["amendment", "cancel"], []],
    ["COMPLETED", [], []],
    ["CANCELLED", [], []],
  ])("%s", (b2bStatus, departure, custom) => {
    expect(allowedActions(makeBooking({ b2bStatus }))).toEqual(departure);
    expect(allowedActions({ ...makeBooking({ b2bStatus }), kind: "CUSTOM" } as unknown as AnyB2BBooking)).toEqual(custom);
  });
});

describe("money", () => {
  it("compares in whole cents", () => {
    expect(toCents(0.1 + 0.2)).toBe(toCents("0.30"));
    expect(toCents(null)).toBe(0);
  });

  it.each(["", "abc", "-5", "1.234", "1,000", "1e5"])("refuses %j as an amount", (v) => expect(parseAmount(v)).toBeNull());
  it("accepts up to two decimals", () => expect(parseAmount(" 1200.50 ")).toBe(1200.5));

  it("lists currencies side by side and never adds them", () => {
    const text = formatTotals([{ currency: "USD", amount: "100.00" }, { currency: "NPR", amount: "5000.00" }]);
    expect(text).toContain("100.00");
    expect(text).toContain("5,000.00");
    expect(text).toContain(" · ");
  });

  it("leaves the receipt under review out of the waiting amount", () => {
    const proof = { method: "BANK_TRANSFER", currency: "USD", reviewNote: null, createdAt: "2026-12-01T00:00:00.000Z" };
    const booking = makeBooking({
      amountPaid: "400.00", outstanding: "1000.00",
      proofs: [{ ...proof, id: "p1", amount: "500.00", status: "PENDING", referenceNo: "A" }, { ...proof, id: "p2", amount: "50.00", status: "PENDING", referenceNo: "B" }] as never,
    });
    expect(bookingBalance(booking)).toMatchObject({ outstanding: 100000, pending: 55000, pendingCount: 2 });
    expect(bookingBalance(booking, "p1")).toMatchObject({ pending: 5000, pendingCount: 1 });
  });

  it("shows an approved receipt once, as the payment it created", () => {
    const booking = makeBooking({
      payments: [{ id: "pay1", receiptNo: "RCP-1", direction: "IN", source: "MANUAL", amount: "400.00", currency: "USD", note: null, createdAt: "2026-12-02T00:00:00.000Z" }] as never,
      proofs: [{ id: "p1", method: "BANK_TRANSFER", currency: "USD", reviewNote: null, amount: "400.00", status: "APPROVED", referenceNo: "A", createdAt: "2026-12-01T00:00:00.000Z" }] as never,
    });
    expect(paymentHistory(booking).map((r) => r.key)).toEqual(["payment:pay1"]);
  });
});

describe("report periods", () => {
  it("needs both days, in order, within a year", () => {
    expect(periodProblem("", "2026-01-01")).toBeTruthy();
    expect(periodProblem("2026-02-01", "2026-01-01")).toBeTruthy();
    expect(periodProblem("2025-01-01", "2026-12-01")).toBeTruthy();
    expect(periodProblem("2026-01-01", "2026-01-31")).toBeNull();
  });
});
