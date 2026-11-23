"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { errorMessage, portal } from "../lib/api";
import { KycFilePicker, newKycRow, validateKycRows, type KycRow } from "./KycFilePicker";
import { Alert, Btn, Card, Input } from "./ui";

interface Form {
  legalName: string; tradeName: string; email: string; phone: string; country: string; city: string; address: string; website: string; taxOrRegNumber: string;
  adminFirstName: string; adminLastName: string; adminEmail: string; adminPassword: string;
}
const EMPTY: Form = { legalName: "", tradeName: "", email: "", phone: "", country: "", city: "", address: "", website: "", taxOrRegNumber: "", adminFirstName: "", adminLastName: "", adminEmail: "", adminPassword: "" };
const STEPS = ["Agency", "Administrator", "KYC documents"];
const EMAIL = /^\S+@\S+\.\S+$/;

function validate(step: number, f: Form): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {};
  if (step === 0) {
    if (f.legalName.trim().length < 2) e.legalName = "Legal name is required";
    if (!EMAIL.test(f.email.trim())) e.email = "Enter a valid business email";
    if (f.country.trim().length < 2) e.country = "Country is required";
  }
  if (step === 1) {
    if (!f.adminFirstName.trim()) e.adminFirstName = "First name is required";
    if (!f.adminLastName.trim()) e.adminLastName = "Last name is required";
    if (!EMAIL.test(f.adminEmail.trim())) e.adminEmail = "Enter a valid email";
    if (f.adminPassword.length < 8 || f.adminPassword.length > 72) e.adminPassword = "8–72 characters";
    else if (!/[A-Za-z]/.test(f.adminPassword) || !/\d/.test(f.adminPassword)) e.adminPassword = "Must contain a letter and a digit";
  }
  return e;
}

/** Public partner application: agency details → admin account → KYC documents, then straight into the portal. */
export function RegisterWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [rows, setRows] = useState<KycRow[]>(() => [newKycRow()]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const next = () => {
    const e = validate(step, form);
    setErrors(e);
    if (Object.keys(e).length === 0) setStep((s) => s + 1);
  };

  const submit = async () => {
    setError(null);
    const withFiles = rows.filter((r) => r.file);
    const problem = validateKycRows(withFiles.length === 0 ? [] : rows, { requireOne: false });
    if (problem) return setError(problem);
    setSubmitting(true);
    try {
      const body = new FormData();
      for (const [k, v] of Object.entries(form)) if (v.trim() !== "" || k === "adminPassword") body.append(k, k === "adminPassword" ? v : v.trim());
      for (const r of withFiles) { body.append("docTypes", r.docType); body.append("documents", r.file as File); }
      await portal.upload("onboarding/register", body);
      try { await portal.login(form.adminEmail.trim(), form.adminPassword); router.replace("/b2b"); }
      catch { router.replace("/b2b/login"); }
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <Image src="/images/brand/logo.png" alt="" width={48} height={48} className="mx-auto mb-4" />
      <h1 className="text-center text-2xl font-bold text-neutral-900">Become a travel partner</h1>
      <p className="mt-1 text-center text-sm text-neutral-500">Apply for a B2B agency account. Our team reviews every application.</p>
      <ol className="my-6 flex flex-wrap items-center justify-center gap-2 text-sm">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span className={`flex size-6 items-center justify-center rounded-full text-xs font-semibold ${i <= step ? "bg-(--b2b-accent) text-white" : "bg-neutral-200 text-neutral-600"}`}>{i < step ? "✓" : i + 1}</span>
            <span className={i === step ? "font-semibold text-neutral-900" : "text-neutral-500"}>{s}</span>
            {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-neutral-300" />}
          </li>
        ))}
      </ol>
      <Card>
        <div className="space-y-4">
          {error && <Alert variant="error" onClose={() => setError(null)}>{error}</Alert>}
          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input id="legalName" label="Legal name" required value={form.legalName} onChange={set("legalName")} error={errors.legalName} />
              <Input id="tradeName" label="Trade name" value={form.tradeName} onChange={set("tradeName")} />
              <Input id="email" type="email" label="Business email" required value={form.email} onChange={set("email")} error={errors.email} />
              <Input id="phone" label="Phone" value={form.phone} onChange={set("phone")} />
              <Input id="country" label="Country" required value={form.country} onChange={set("country")} error={errors.country} />
              <Input id="city" label="City" value={form.city} onChange={set("city")} />
              <div className="sm:col-span-2"><Input id="address" label="Address" value={form.address} onChange={set("address")} /></div>
              <Input id="website" label="Website" value={form.website} onChange={set("website")} />
              <Input id="taxOrRegNumber" label="Tax / registration number" hint="PAN, VAT or business registration no." value={form.taxOrRegNumber} onChange={set("taxOrRegNumber")} />
            </div>
          )}
          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input id="adminFirstName" label="First name" required value={form.adminFirstName} onChange={set("adminFirstName")} error={errors.adminFirstName} />
              <Input id="adminLastName" label="Last name" required value={form.adminLastName} onChange={set("adminLastName")} error={errors.adminLastName} />
              <Input id="adminEmail" type="email" label="Login email" required autoComplete="username" value={form.adminEmail} onChange={set("adminEmail")} error={errors.adminEmail} />
              <Input id="adminPassword" type="password" label="Password" required autoComplete="new-password" hint="8+ characters with a letter and a digit" value={form.adminPassword} onChange={set("adminPassword")} error={errors.adminPassword} />
            </div>
          )}
          {step === 2 && (
            <div className="space-y-3">
              <p className="text-sm text-neutral-600">Upload your business registration, tax certificate and trade licence / IATA / TAAN membership. You can also add or replace documents later from your dashboard.</p>
              <KycFilePicker rows={rows} onChange={setRows} disabled={submitting} />
            </div>
          )}
          <div className="flex items-center justify-between pt-2">
            {step > 0 ? <Btn key="back" variant="secondary" onClick={() => setStep((s) => s - 1)} disabled={submitting}>Back</Btn> : <span />}
            {step < STEPS.length - 1 ? <Btn key="next" onClick={next}>Continue</Btn> : <Btn key="submit" onClick={submit} loading={submitting}>Submit application</Btn>}
          </div>
        </div>
      </Card>
      <p className="mt-4 text-center text-sm text-neutral-500">Already applied? <Link href="/b2b/login" className="font-medium text-primary-600 hover:underline">Sign in</Link></p>
    </div>
  );
}
