import { describe, expect, it } from "vitest";
import { agencyInitials } from "./b2b-helpers";

describe("agencyInitials", () => {
  it.each([
    ["Everest New Agency (demo)", "EN"],
    ["Summit Credit Tours (demo)", "SC"],
    ["Himalaya Travels Pvt. Ltd. (demo)", "HT"],
    ["QA Test Travels", "QT"],
    ["Acme", "AC"],
    ["  (demo) Annapurna  & Co. ", "AC"],
    ["123 Nepal Treks", "NT"],
    ["Unclosed (demo", "UN"],
    ["(demo)", ""],
    ["", ""],
  ])("%s → %s", (name, expected) => {
    expect(agencyInitials(name)).toBe(expected);
  });
});
