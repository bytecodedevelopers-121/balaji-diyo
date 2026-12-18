"use client";

import { useRef, useState, type FormEvent } from "react";
import { Captcha, type CaptchaHandle } from "@/components/ui/Captcha/Captcha";
import { countries } from "@/config/contact-form-options";
import { isApiEnvelope } from "@/lib/api/api-response";

/** Partnership kinds; the values are the inquiry `type`s the admin groups under "Partnership". */
const PARTNER_TYPES = [
  { value: "partner-agency", label: "Travel agency / Tour operator" },
  { value: "partner-brand", label: "Brand / Business" },
  { value: "partner-creator", label: "Content creator / Influencer" },
  { value: "affiliate", label: "Affiliate programme" },
];

/** The "Partner with Us" form. Posts to the public `POST /contacts` endpoint as a partnership inquiry. */
export function PartnerForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const captcha = useRef<CaptchaHandle>(null);
  const captchaRequired = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const v = (key: string) => String(data.get(key) ?? "").trim();
    const lines = [
      `Company: ${v("company")}`,
      v("website") && `Website: ${v("website")}`,
      v("country") && `Country: ${v("country")}`,
      `Partnership type: ${PARTNER_TYPES.find((t) => t.value === v("type"))?.label ?? v("type")}`,
    ].filter(Boolean);
    setStatus("sending");
    setError(null);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/contacts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: v("name"),
          email: v("email"),
          phone: v("phone") || undefined,
          type: v("type"),
          url: window.location.pathname,
          message: `${lines.join("\n")}\n\n${v("message") || "No additional message provided."}`.slice(0, 3000),
          captchaToken: token ?? undefined,
        }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(isApiEnvelope(body) ? body.message : "");
      form.reset();
      setStatus("sent");
    } catch (cause) {
      setError((cause instanceof Error && cause.message) || "Sorry, your request could not be sent. Please try again.");
      setStatus("idle");
    }
    setToken(null);
    captcha.current?.reset();
  }

  return (
    <form className="f" onSubmit={submit}>
      <div className="row">
        <div><label htmlFor="pf-company">Company / Organisation</label><input id="pf-company" name="company" required maxLength={150} /></div>
        <div><label htmlFor="pf-website">Website</label><input id="pf-website" name="website" maxLength={150} placeholder="https://" /></div>
      </div>
      <div className="row">
        <div><label htmlFor="pf-name">Contact person</label><input id="pf-name" name="name" required maxLength={255} /></div>
        <div><label htmlFor="pf-email">Email</label><input id="pf-email" type="email" name="email" required maxLength={255} /></div>
      </div>
      <div className="row">
        <div><label htmlFor="pf-phone">Phone / WhatsApp</label><input id="pf-phone" name="phone" maxLength={50} /></div>
        <div>
          <label htmlFor="pf-country">Country</label>
          <select id="pf-country" name="country" defaultValue="">
            <option value="">Select country</option>
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="pf-type">Partnership type</label>
        <select id="pf-type" name="type" defaultValue={PARTNER_TYPES[0].value} required>
          {PARTNER_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>
      <div><label htmlFor="pf-message">How would you like to work with us?</label><textarea id="pf-message" name="message" rows={5} maxLength={2000} /></div>
      <Captcha ref={captcha} onVerify={setToken} />
      <button className="btn red" type="submit" disabled={status === "sending" || (captchaRequired && !token)}>
        {status === "sending" ? "Sending…" : "Submit Partnership Request"}
      </button>
      <div className="fmsg" role="status">
        {status === "sent" ? <div className="ok">Thank you – we have received your request and will get in touch shortly.</div> : null}
        {error ? <div className="err">{error}</div> : null}
      </div>
    </form>
  );
}
