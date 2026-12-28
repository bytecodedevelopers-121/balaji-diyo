import { describe, expect, it } from "vitest";
import { staffPortalRedirects } from "./staff-portal-routes";

describe("staffPortalRedirects", () => {
  it("sends every old staff screen to the admin app", () => {
    const rules = staffPortalRedirects("https://admin.example.com/");
    expect(rules.find((r) => r.source === "/b2b/ops/bookings/:id")?.destination).toBe("https://admin.example.com/b2b/bookings/:id");
    expect(rules.every((r) => r.destination.startsWith("https://admin.example.com/b2b/") && !r.permanent)).toBe(true);
    expect(rules.at(-1)?.source).toBe("/b2b/ops/:path*");
  });

  it("falls back to the agency sign-in when the admin app's address isn't set", () => {
    expect(staffPortalRedirects(undefined)).toEqual([{ source: "/b2b/ops/:path*", destination: "/b2b/login", permanent: false }]);
  });

  it("refuses an address that isn't an origin", () => {
    expect(() => staffPortalRedirects("admin.example.com")).toThrow(/ADMIN_URL/);
    expect(() => staffPortalRedirects("https://admin.example.com/app")).toThrow(/ADMIN_URL/);
  });
});
