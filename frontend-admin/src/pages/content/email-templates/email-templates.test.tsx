import { HttpResponse, http } from "msw";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it } from "vitest";
import EmailTemplateEditPage from "./EmailTemplateEditPage";
import EmailTemplatesPage from "./EmailTemplatesPage";
import { useAuthStore } from "@/store/auth.store";
import { signInWith } from "@/test/b2b-fixtures";
import { renderWithQuery } from "@/test/render";
import { server } from "@/test/server";
import type { EmailTemplate, UpdateEmailTemplateDto } from "@/types/email-template";

// jsdom has no layout, which the editor asks for when it scrolls to the cursor.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

const API = "http://localhost:5000/api/email-templates";
const KEY = "b2b.booking_submitted";
const initialAuth = useAuthStore.getInitialState();
const ok = (data: unknown) => HttpResponse.json({ status: "success", statusCode: 200, message: "Done", data });
const template: EmailTemplate = {
  key: KEY, name: "B2B booking awaiting approval", description: "Sent to staff", subject: "New: ", heading: "Heading", bodyHtml: "<p>Body</p>", buttonLabel: "Review",
  recipients: ["ops@example.test"], isActive: true, version: 3, updatedAt: null, updatedBy: null,
  setup: { smtpConfigured: true, adminUrlConfigured: true, fallbackRecipients: [] },
  variables: [{ name: "bookingRef", label: "Booking reference", sample: "BA-1450" }],
};
let saved: UpdateEmailTemplateDto | null;

const open = (path: string) =>
  renderWithQuery(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/email-templates" element={<EmailTemplatesPage />} />
        <Route path="/email-templates/:key" element={<EmailTemplateEditPage />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  saved = null;
  signInWith("read:email_template", "update:email_template");
  server.use(
    http.get(`${API}/${KEY}`, () => ok(template)),
    http.post(`${API}/${KEY}/preview`, async ({ request }) => ok({ subject: ((await request.json()) as { subject: string }).subject, html: "<p>Rendered</p>" })),
    http.put(`${API}/${KEY}`, async ({ request }) => {
      saved = (await request.json()) as UpdateEmailTemplateDto;
      return ok({ ...template, ...saved, version: 4 });
    }),
  );
});
afterEach(() => useAuthStore.setState(initialAuth, true));

it("inserts a detail where the cursor is and saves the cleaned-up recipients with the loaded version", async () => {
  const user = userEvent.setup();
  open(`/email-templates/${KEY}`);
  await user.click(await screen.findByLabelText(/Subject/));
  await user.click(screen.getByRole("button", { name: "Booking reference" }));
  expect(screen.getByLabelText(/Subject/)).toHaveValue("New: {{bookingRef}}");
  await user.type(screen.getByLabelText("Recipients"), "\nSales@example.test, ops@example.test");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(saved).toMatchObject({ subject: "New: {{bookingRef}}", recipients: ["ops@example.test", "sales@example.test"], isActive: true, version: 3 }));
});

it("inserts a detail into the message when no single-line field has the cursor", async () => {
  const user = userEvent.setup();
  open(`/email-templates/${KEY}`);
  await screen.findByText("Body");
  await user.click(screen.getByRole("button", { name: "Booking reference" }));
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(saved?.bodyHtml).toContain("{{bookingRef}}"));
});

it("previews in a locked-down frame and explains a refused save", async () => {
  server.use(http.put(`${API}/${KEY}`, () => HttpResponse.json({ status: "error", statusCode: 409, message: "Someone else changed this template", data: null }, { status: 409 })));
  const user = userEvent.setup();
  open(`/email-templates/${KEY}`);
  const frame = await screen.findByTitle("Email preview");
  expect(frame).toHaveAttribute("sandbox", "");
  expect(frame).toHaveAttribute("srcdoc", "<p>Rendered</p>");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByText("Someone else changed this template")).toBeInTheDocument();
});

it("is read-only without the update permission", async () => {
  signInWith("read:email_template");
  open(`/email-templates/${KEY}`);
  expect(await screen.findByLabelText(/Subject/)).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
});

it("warns about missing setup and retries a failed delivery", async () => {
  let retried = "";
  server.use(
    http.get(API, () => ok([{ ...template, recipients: [], setup: { smtpConfigured: false, adminUrlConfigured: false, fallbackRecipients: [] } }])),
    http.get(`${API}/deliveries`, () =>
      ok({
        items: [{ id: "d1", templateKey: KEY, recipient: "ops@example.test", status: "FAILED", attemptCount: 5, nextAttemptAt: "2026-12-29T10:00:00.000Z", subject: null, lastError: "connect ECONNREFUSED", sentAt: null, createdAt: "2026-12-29T09:00:00.000Z" }],
        meta: { currentPage: 1, perPage: 15, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
      }),
    ),
    http.post(`${API}/deliveries/:id/retry`, ({ params }) => {
      retried = params.id as string;
      return ok(null);
    }),
  );
  open("/email-templates");
  expect(await screen.findByText("connect ECONNREFUSED")).toBeInTheDocument();
  for (const title of ["Emails are not being sent", "No recipients", "The email has no review button"]) expect(await screen.findByText(title)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(retried).toBe("d1"));
});
