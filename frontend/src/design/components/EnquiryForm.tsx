"use client";

import { useRef, useState, type FormEvent } from "react";
import { Captcha, type CaptchaHandle } from "@/components/ui/Captcha/Captcha";
import { isApiEnvelope } from "@/lib/api/api-response";

/** Contact and inquiry forms; both post to the public `POST /contacts` endpoint. */
export function EnquiryForm({
  packages,
  defaultPackageId,
  submitLabel = "Send Message",
}: {
  packages?: { id: string; title: string }[];
  /** Package preselected in the dropdown (e.g. arriving from a package's "Enquire Now"). */
  defaultPackageId?: string;
  submitLabel?: string;
}) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const captcha = useRef<CaptchaHandle>(null);
  const captchaRequired = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const subject = value("subject");
    const packageId = value("packageId");
    setStatus("sending");
    setError(null);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/contacts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: value("name"),
          email: value("email"),
          phone: value("phone"),
          // Package enquiries are grouped under "Trip Enquiry" in the admin inbox.
          type: packageId ? "trip-enquiry" : "general",
          url: window.location.pathname,
          message: subject ? `Subject: ${subject}\n\n${value("message")}` : value("message"),
          packageId: packageId || undefined,
          numberOfTraveller: Number(value("travellers")) || undefined,
          captchaToken: token ?? undefined,
        }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(isApiEnvelope(body) ? body.message : "");
      form.reset();
      setStatus("sent");
    } catch (cause) {
      setError((cause instanceof Error && cause.message) || "Sorry, your message could not be sent. Please try again.");
      setStatus("idle");
    }
    setToken(null);
    captcha.current?.reset();
  }

  return (
    <form className="f" onSubmit={submit}>
      <div className="row">
        <div><label htmlFor="ef-name">Name</label><input id="ef-name" name="name" required maxLength={255} /></div>
        <div><label htmlFor="ef-email">Email</label><input id="ef-email" type="email" name="email" required maxLength={255} /></div>
      </div>
      <div className="row">
        <div><label htmlFor="ef-phone">Phone / WhatsApp</label><input id="ef-phone" name="phone" maxLength={50} /></div>
        {packages ? (
          <div><label htmlFor="ef-pax">Travellers</label><input id="ef-pax" type="number" name="travellers" min={1} max={100} /></div>
        ) : (
          <div><label htmlFor="ef-subject">Subject</label><input id="ef-subject" name="subject" maxLength={200} /></div>
        )}
      </div>
      {packages ? (
        <div>
          <label htmlFor="ef-package">Package / service</label>
          <select id="ef-package" name="packageId" defaultValue={defaultPackageId ?? ""}>
            <option value="">General travel inquiry</option>
            {packages.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
      ) : null}
      <div><label htmlFor="ef-message">Message</label><textarea id="ef-message" name="message" rows={5} required maxLength={2500} /></div>
      <Captcha ref={captcha} onVerify={setToken} />
      <button className="btn red" type="submit" disabled={status === "sending" || (captchaRequired && !token)}>
        {status === "sending" ? "Sending…" : submitLabel}
      </button>
      <div className="fmsg" role="status">
        {status === "sent" ? <div className="ok">Thank you – your message has been received. Our team will reply shortly.</div> : null}
        {error ? <div className="err">{error}</div> : null}
      </div>
    </form>
  );
}
