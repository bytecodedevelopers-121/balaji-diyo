import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TravellerFields, emptyTraveller, travellerErrors, validateTravellers } from "./TravellerFields";
import { identityOf } from "./TravellerDocuments";
import type { TravellerInput } from "../types";

vi.mock("../lib/api", async (load) => ({ ...(await load<typeof import("../lib/api")>()), useQuery: () => ({ loading: false, error: null, reload: () => {} }) }));

const file = new File(["x"], "passport.pdf", { type: "application/pdf" });
const complete: TravellerInput = { ...emptyTraveller(true), fullName: "Tara", email: "t@example.test", nationality: "Nepal", countryCode: "+977", mobileNumber: "9800000000", passportNo: "P1", identityDoc: { docType: "PASSPORT_FRONT", file } };
const checkout = { requireDocuments: true };

describe("required traveller details", () => {
  it("accepts a complete traveller", () => expect(validateTravellers([complete], checkout)).toBeNull());
  it("needs a mobile and a passport / ID number, not just spaces", () => {
    expect(Object.keys(travellerErrors([{ ...complete, mobileNumber: " ", passportNo: "" }], checkout)[0])).toEqual(["mobileNumber", "passportNo"]);
  });
  it("needs a passport file of an accepted type; other documents stay optional", () => {
    for (const bad of [undefined, { docType: "PASSPORT_FRONT" as const, file: null }, { docType: "PASSPORT_FRONT" as const, file: new File(["x"], "p.docx", { type: "application/msword" }) }])
      expect(travellerErrors([{ ...complete, identityDoc: bad, documents: [{ id: "1", name: "Visa", file }] }], checkout)[0].identityDoc).toBeTruthy();
    expect(travellerErrors([{ ...complete, documents: [{ id: "1", name: "", file }] }], checkout)[0].documents).toBeTruthy();
  });
  it("takes an ID proof from Indian nationals only", () => {
    const withId = { ...complete, identityDoc: { docType: "ID_PROOF" as const, file } };
    expect(identityOf({ ...withId, nationality: "India" }).docType).toBe("ID_PROOF");
    expect(identityOf(withId).docType).toBe("PASSPORT_FRONT");
  });
  it("does not ask for documents where they can't be uploaded", () => expect(validateTravellers([{ ...complete, identityDoc: undefined }])).toBeNull());
  it("shows each problem next to its field", () => {
    const rows = [emptyTraveller(true)];
    render(<TravellerFields travellers={rows} onChange={() => {}} errors={travellerErrors(rows, checkout)} withDocuments />);
    for (const label of [/^Mobile/, /^Passport \/ ID no\./]) expect(screen.getByLabelText(label)).toBeRequired();
    for (const text of ["Mobile number is required", "Passport / ID number is required", "Upload the passport photo page", /can't approve the booking without it/]) expect(screen.getByText(text)).toBeInTheDocument();
  });
});
