import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it("keeps portal paths, with queries", () => {
    expect(safeNext("/b2b/bookings")).toBe("/b2b/bookings");
    expect(safeNext("/b2b/checkout?departureId=abc&markup=10")).toBe("/b2b/checkout?departureId=abc&markup=10");
    expect(safeNext("/b2b")).toBe("/b2b");
  });

  it("falls back to the dashboard for anything else", () => {
    for (const bad of [null, "", "/", "/admin", "https://evil.test", "//evil.test", "/b2b.evil.test", "/b2bx", "javascript:alert(1)", "/b2b/\\evil", "/b2b/<script>"]) {
      expect(safeNext(bad)).toBe("/b2b");
    }
  });
});
