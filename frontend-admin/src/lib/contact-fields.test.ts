import { describe, expect, it } from "vitest";
import { canonicalCountry, isValidPhone, normalizeWebsite } from "./contact-fields";

describe("contact field validation (BUG-04)", () => {
  it.each([["+977 9801234567", true], ["01-4412345", true], ["(+91) 98765 43210", true], ["abcd", false], ["123", false], ["+977 98012345678901", false]])("phone %s → %s", (v, ok) => {
    expect(isValidPhone(v)).toBe(ok);
  });

  it.each([["agency.com", "https://agency.com"], ["https://www.agency.com.np/b2b", "https://www.agency.com.np/b2b"], ["abc", null], ["localhost", null], ["ftp://agency.com", null], ["agency .com", null]])("website %s → %s", (v, out) => {
    expect(normalizeWebsite(v)).toBe(out);
  });

  it.each([["nepal", "Nepal"], ["NP", "Nepal"], ["uae", "United Arab Emirates"], [" United   States ", "United States"], ["xyz", null], ["", null]])("country %s → %s", (v, out) => {
    expect(canonicalCountry(v)).toBe(out);
  });
});
