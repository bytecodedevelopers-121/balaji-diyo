"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { errorMessage, portal } from "../lib/api";
import { KycFilePicker, newKycRow, validateKycRows, type KycRow } from "./KycFilePicker";
import { countries } from "@/config/contact-form-options";
import { Alert, Btn, Card, Input, Select } from "./ui";

const COUNTRY_OPTIONS = countries.map((c) => ({ value: c, label: c }));

interface Form {
  legalName: string; tradeName: string; email: string; phone: string; country: string; city: string; address: string; website: string; taxOrRegNumber: string;
  adminFirstName: string; adminLastName: string; adminEmail: string; adminPassword: string; confirmPassword: string;
}
type Errors = Partial<Record<keyof Form, string>>;
const EMPTY: Form = { legalName: "", tradeName: "", email: "", phone: "", country: "", city: "", address: "", website: "", taxOrRegNumber: "", adminFirstName: "", adminLastName: "", adminEmail: "", adminPassword: "", confirmPassword: "" };
const STEPS = ["Agency", "Administrator", "KYC documents"];
const STEP_FIELDS: (keyof Form)[][] = [
  ["legalName", "tradeName", "email", "phone", "country", "city", "address", "website", "taxOrRegNumber"],
  ["adminFirstName", "adminLastName", "adminEmail", "adminPassword", "confirmPassword"],
  [],
];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[0-9][0-9\s\-().]{5,}$/;

/** Field-level rules; mirrors the backend RegisterPartnerDto so users never hit a surprise server error. */
function validateField(k: keyof Form, f: Form): string | undefined {
  const v = f[k].trim();
  switch (k) {
    case "legalName": return v.length < 2 ? "Enter your registered agency name" : v.length > 200 ? "Max 200 characters" : undefined;
    case "tradeName": return v.length > 200 ? "Max 200 characters" : undefined;
    case "email": return !EMAIL.test(v) ? "Enter a valid business email, e.g. info@agency.com" : undefined;
    case "phone": return v && (!PHONE.test(v) || v.replace(/\D/g, "").length < 7) ? "Enter a valid phone number, e.g. +977 98XXXXXXXX" : v.length > 40 ? "Max 40 characters" : undefined;
    case "country": return v.length < 2 ? "Country is required" : undefined;
    case "city": return v.length > 100 ? "Max 100 characters" : undefined;
    case "address": return v.length > 300 ? "Max 300 characters" : undefined;
    case "website": {
      if (!v) return undefined;
      try { const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`); return u.hostname.includes(".") ? undefined : "Enter a valid website, e.g. www.agency.com"; }
      catch { return "Enter a valid website, e.g. www.agency.com"; }
    }
    case "taxOrRegNumber": return v.length > 100 ? "Max 100 characters" : undefined;
    case "adminFirstName": return !v ? "First name is required" : v.length > 80 ? "Max 80 characters" : undefined;
    case "adminLastName": return !v ? "Last name is required" : v.length > 80 ? "Max 80 characters" : undefined;
    case "adminEmail": return !EMAIL.test(v) ? "Enter a valid email address" : undefined;
    case "adminPassword": {
      const p = f.adminPassword;
      if (p.length < 8) return "At least 8 characters";
      if (p.length > 72) return "At most 72 characters";
      if (!/[A-Za-z]/.test(p)) return "Must contain a letter";
      if (!/\d/.test(p)) return "Must contain a digit";
      return undefined;
    }
    case "confirmPassword": return f.confirmPassword !== f.adminPassword ? "Passwords do not match" : undefined;
  }
}
function validateStep(step: number, f: Form): Errors {
  const e: Errors = {};
  for (const k of STEP_FIELDS[step]) { const m = validateField(k, f); if (m) e[k] = m; }
  return e;
}

function strength(p: string): { score: number; label: string } {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[A-Za-z]/.test(p) && /\d/.test(p)) s++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return { score: s, label: ["Too weak", "Weak", "Fair", "Good", "Strong"][s] };
}
const BAR = ["bg-neutral-200", "bg-red-500", "bg-amber-500", "bg-lime-500", "bg-green-600"];

/** Public partner application: agency details → admin account → KYC documents, then straight into the portal. */
export function RegisterWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof Form, boolean>>>({});
  const [rows, setRows] = useState<KycRow[]>(() => [newKycRow()]);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const set = (k: keyof Form) => (e: { target: { value: string } }) => {
    const next = { ...form, [k]: e.target.value };
    setForm(next);
    // Once a field has been visited, re-validate live so the error clears as soon as it's fixed.
    if (touched[k]) setErrors((er) => ({ ...er, [k]: validateField(k, next), ...(k === "adminPassword" && touched.confirmPassword ? { confirmPassword: validateField("confirmPassword", next) } : {}) }));
  };
  const blur = (k: keyof Form) => () => {
    if (form[k] === "" && !touched[k] && !STEP_FIELDS[step].includes(k)) return;
    setTouched((t) => ({ ...t, [k]: true }));
    setErrors((er) => ({ ...er, [k]: validateField(k, form) }));
  };
  const field = (k: keyof Form) => ({ id: k, value: form[k], onChange: set(k), onBlur: blur(k), error: errors[k] });

  const focusFirstError = (e: Errors) => {
    const first = Object.keys(e)[0];
    if (first) formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus();
  };

  const next = () => {
    const e = validateStep(step, form);
    setErrors(e);
    setTouched((t) => ({ ...t, ...Object.fromEntries(STEP_FIELDS[step].map((k) => [k, true])) }));
    if (Object.keys(e).length) return focusFirstError(e);
    setError(null);
    setStep((s) => s + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (step < STEPS.length - 1) return next();
    setError(null);
    const withFiles = rows.filter((r) => r.file);
    const problem = validateKycRows(withFiles, { requireOne: false });
    if (problem) return setError(problem);
    if (!agree) return setError("Please confirm the declaration to submit your application.");
    setSubmitting(true);
    try {
      const body = new FormData();
      for (const [k, v] of Object.entries(form)) {
        if (k === "confirmPassword") continue;
        if (k === "adminPassword") body.append(k, v);
        else if (v.trim() !== "") body.append(k, k === "website" && !/^https?:\/\//i.test(v.trim()) ? `https://${v.trim()}` : v.trim());
      }
      for (const r of withFiles) { body.append("docTypes", r.docType); body.append("documents", r.file as File); }
      await portal.upload("onboarding/register", body);
      try { await portal.login(form.adminEmail.trim(), form.adminPassword); router.replace("/b2b"); }
      catch { router.replace("/b2b/login"); }
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setSubmitting(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const pw = strength(form.adminPassword);

  return (
    <div className="mx-auto max-w-2xl">
      <Image src="/images/brand/logo.png" alt="" width={48} height={48} className="mx-auto mb-4" />
      <h1 className="text-center text-2xl font-bold text-neutral-900">Become a travel partner</h1>
      <p className="mt-1 text-center text-sm text-neutral-500">Apply for a B2B agency account. Our team reviews every application, usually within 1–2 business days.</p>

      <ol aria-label="Progress" className="my-8 flex items-start justify-center">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className="relative flex w-28 flex-col items-center text-center sm:w-36">
            {i > 0 && <span aria-hidden className={`absolute right-1/2 top-3.5 h-0.5 w-full ${i <= step ? "bg-(--b2b-accent)" : "bg-neutral-200"}`} />}
            <span className={`relative z-10 flex size-7 items-center justify-center rounded-full text-xs font-semibold ring-4 ring-white ${i < step ? "bg-(--b2b-accent) text-white" : i === step ? "border-2 border-(--b2b-accent) bg-white text-(--b2b-accent)" : "bg-neutral-200 text-neutral-500"}`}>
              {i < step ? <Check className="size-4" aria-label="Completed" /> : i + 1}
            </span>
            <span className={`mt-2 text-xs sm:text-sm ${i === step ? "font-semibold text-neutral-900" : "text-neutral-500"}`}>{s}</span>
          </li>
        ))}
      </ol>

      <Card className="p-6 sm:p-8">
        <form ref={formRef} onSubmit={submit} noValidate className="space-y-6">
          {error && <Alert variant="error" onClose={() => setError(null)}>{error}</Alert>}

          {step === 0 && (
            <>
              <div><h2 className="text-base font-semibold text-neutral-900">Agency details</h2><p className="text-sm text-neutral-500">Fields marked <span className="text-red-500">*</span> are required.</p></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input {...field("legalName")} label="Legal name" required autoComplete="organization" placeholder="As on your registration" maxLength={200} />
                <Input {...field("tradeName")} label="Trade name" placeholder="If different" maxLength={200} />
                <Input {...field("email")} type="email" label="Business email" required autoComplete="email" inputMode="email" placeholder="info@agency.com" maxLength={254} />
                <Input {...field("phone")} type="tel" label="Phone" autoComplete="tel" inputMode="tel" placeholder="+977 98XXXXXXXX" maxLength={40} />
                <Select {...field("country")} label="Country" required autoComplete="country-name" placeholder="Select country" options={COUNTRY_OPTIONS} />
                <Input {...field("city")} label="City" autoComplete="address-level2" maxLength={100} />
                <div className="sm:col-span-2"><Input {...field("address")} label="Address" autoComplete="street-address" maxLength={300} /></div>
                <Input {...field("website")} label="Website" inputMode="url" autoComplete="url" placeholder="www.agency.com" maxLength={200} />
                <Input {...field("taxOrRegNumber")} label="Tax / registration number" hint="PAN, VAT or business registration no." maxLength={100} />
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div><h2 className="text-base font-semibold text-neutral-900">Administrator account</h2><p className="text-sm text-neutral-500">This person manages the agency account and can invite teammates later.</p></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input {...field("adminFirstName")} label="First name" required autoComplete="given-name" maxLength={80} />
                <Input {...field("adminLastName")} label="Last name" required autoComplete="family-name" maxLength={80} />
                <div className="sm:col-span-2"><Input {...field("adminEmail")} type="email" label="Login email" required autoComplete="username" inputMode="email" maxLength={254} /></div>
                <div>
                  <Input {...field("adminPassword")} type="password" label="Password" required autoComplete="new-password" maxLength={72} hint={form.adminPassword ? undefined : "8+ characters with a letter and a digit"} />
                  {form.adminPassword && (
                    <div className="mt-2" aria-live="polite">
                      <div className="flex gap-1">{[1, 2, 3, 4].map((n) => <span key={n} className={`h-1.5 flex-1 rounded-full ${pw.score >= n ? BAR[pw.score] : "bg-neutral-200"}`} />)}</div>
                      <p className="mt-1 text-xs text-neutral-500">Strength: {pw.label}</p>
                    </div>
                  )}
                </div>
                <Input {...field("confirmPassword")} type="password" label="Confirm password" required autoComplete="new-password" maxLength={72} />
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div><h2 className="text-base font-semibold text-neutral-900">KYC documents</h2><p className="text-sm text-neutral-500">Business registration, tax certificate and trade licence / IATA / TAAN membership help us approve you faster. You can also add or replace documents later from your dashboard.</p></div>
              <KycFilePicker rows={rows} onChange={setRows} disabled={submitting} />
              <label className="flex items-start gap-3 rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} disabled={submitting} className="mt-0.5 size-4 rounded border-neutral-300 accent-(--b2b-accent)" />
                <span>I confirm the information provided is accurate and I am authorised to apply on behalf of this agency.</span>
              </label>
            </>
          )}

          <div className="flex items-center justify-between border-t border-neutral-100 pt-5">
            {step > 0 ? <Btn variant="secondary" onClick={() => { setError(null); setStep((s) => s - 1); }} disabled={submitting}>Back</Btn> : <span />}
            {step < STEPS.length - 1
              ? <Btn key="next" onClick={next}>Continue</Btn>
              : <Btn key="submit" type="submit" loading={submitting}>Submit application</Btn>}
          </div>
        </form>
      </Card>
      <p className="mt-4 text-center text-sm text-neutral-500">Already applied? <Link href="/b2b/login" className="font-medium text-(--b2b-accent) hover:underline">Sign in</Link></p>
    </div>
  );
}
