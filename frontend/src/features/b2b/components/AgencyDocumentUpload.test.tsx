import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AgencyDocumentUpload } from "./AgencyDocumentUpload";
import { portal } from "../lib/api";

beforeEach(() => vi.restoreAllMocks());

const pick = (file: File) => fireEvent.change(screen.getByLabelText(/^File/), { target: { files: [file] } });
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Upload" }));

it("requires a name and an allowed file", () => {
  const upload = vi.spyOn(portal, "upload");
  render(<AgencyDocumentUpload onUploaded={() => {}} />);
  submit();
  expect(screen.getByText("Enter a document name")).toBeTruthy();
  expect(screen.getByText("Choose a file")).toBeTruthy();
  pick(new File(["x"], "a.txt", { type: "text/plain" }));
  submit();
  expect(screen.getByText("Use a PDF, JPG, PNG or WebP file")).toBeTruthy();
  expect(upload).not.toHaveBeenCalled();
});

it("sends the named file, then clears the form and refreshes the list", async () => {
  const upload = vi.spyOn(portal, "upload").mockResolvedValue({ id: "d1" });
  const onUploaded = vi.fn();
  render(<AgencyDocumentUpload onUploaded={onUploaded} />);
  const name = screen.getByLabelText(/^Document name/) as HTMLInputElement;
  fireEvent.change(name, { target: { value: " PAN certificate " } });
  const file = new File(["%PDF-"], "pan.pdf", { type: "application/pdf" });
  pick(file);
  submit();
  await waitFor(() => expect(onUploaded).toHaveBeenCalledOnce());
  const [path, form] = upload.mock.calls[0]!;
  expect(path).toBe("kyc-documents");
  expect(form.get("docType")).toBe("PAN certificate");
  expect((form.get("document") as File).name).toBe("pan.pdf");
  expect(name.value).toBe("");
});
