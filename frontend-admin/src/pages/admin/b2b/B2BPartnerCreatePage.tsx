import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Building2, CheckCircle2, ExternalLink, KeyRound, Mail, ShieldCheck, UserRound } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { FormSection } from "@/components/form/FormSection";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { PartnerContactsEditor, cleanContacts, validateContacts } from "@/components/b2b/PartnerContactsEditor";
import { AgencyMark, CopyField } from "@/components/b2b/b2b-ui";
import { useCreatePartner } from "@/hooks/queries/useB2B";
import { usePermission } from "@/hooks/usePermission";
import { getErrorMessage, getFieldErrors } from "@/lib/apiError";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import { COUNTRY_NAMES, canonicalCountry, isValidPhone, normalizeWebsite } from "@/lib/contact-fields";
import type { PartnerContact } from "@/types/b2b";
import type { PartnerLoginCredentials } from "@/services/b2b.service";

const formatDateTime = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

// Usual markets first, then every country.
const COMMON_COUNTRIES = ["Nepal", "India", "Bangladesh", "Bhutan", "Sri Lanka", "China"];
const COUNTRIES = [...COMMON_COUNTRIES, ...COUNTRY_NAMES.filter((c) => !COMMON_COUNTRIES.includes(c))];

const optional = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`);
const schema = z.object({
  legalName: z.string().trim().min(2, "Enter the registered business name").max(200),
  tradeName: optional(200),
  email: z.string().trim().min(1, "Enter the agency email").email("Enter a valid email address").max(254),
  phone: optional(40).refine((v) => v === "" || isValidPhone(v), "Enter a valid phone number, e.g. +977 9801234567"),
  website: optional(200).refine((v) => v === "" || normalizeWebsite(v) !== null, "Enter a valid website, e.g. https://agency.com"),
  country: z.string().trim().min(1, "Enter the country").max(100).refine((v) => canonicalCountry(v) !== null, "Choose a country from the list"),
  city: optional(100),
  address: optional(300),
  taxOrRegNumber: optional(100),
  currency: z.enum(["NPR", "INR", "USD"]),
  adminFirstName: z.string().trim().min(1, "Enter a first name").max(80),
  adminLastName: z.string().trim().min(1, "Enter a last name").max(80),
  adminEmail: z.string().trim().min(1, "Enter the login email").email("Enter a valid email address").max(254),
});
type FormValues = z.infer<typeof schema>;

const DEFAULTS: FormValues = { legalName: "", tradeName: "", email: "", phone: "", website: "", country: "", city: "", address: "", taxOrRegNumber: "", currency: "USD", adminFirstName: "", adminLastName: "", adminEmail: "" };

/** The admin layout scrolls <main>, not the window. */
const scrollToTop = () => document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });

type Created = { id: string; code: string; name: string; credentials: PartnerLoginCredentials };

function SuccessView({ created, onAnother }: { created: Created; onAnother: () => void }) {
  return (
    <div className="mx-auto max-w-2xl">
      <PageCard padding="lg">
        <div className="flex flex-col items-center text-center">
          <span className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-green-600"><CheckCircle2 className="h-8 w-8" /></span>
          <h2 className="text-xl font-bold text-gray-900">{created.name} is ready</h2>
          <p className="mt-1 text-sm text-gray-500">Partner code <span className="font-mono font-semibold text-gray-800">{created.code}</span> · status <span className="font-semibold text-green-700">Active</span></p>
        </div>

        <div className="mt-8 space-y-4">
          {created.credentials.emailed ? (
            <div className="flex gap-3 rounded-xl border border-emerald-100 bg-emerald-50/60 p-4 text-sm text-emerald-900">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <p>
                Login details were emailed to <strong>{created.credentials.loginEmail}</strong>: their login email and a temporary password,
                valid until <strong className="tabular-nums">{formatDateTime(created.credentials.expiresAt)}</strong>. They choose their own password at first sign-in.
              </p>
            </div>
          ) : (
            <>
              <Alert variant="warning" title="Welcome email could not be sent" message="Share these login details with the agency admin over a channel you trust. The temporary password is shown only now." />
              <div className="space-y-3">
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700"><UserRound className="h-4 w-4 text-gray-400" />Login email</p>
                  <CopyField value={created.credentials.loginEmail} label="Login email" mono={false} />
                </div>
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700"><KeyRound className="h-4 w-4 text-gray-400" />Temporary password</p>
                  <CopyField value={created.credentials.temporaryPassword ?? ""} label="Temporary password" />
                </div>
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700"><ExternalLink className="h-4 w-4 text-gray-400" />Sign-in page</p>
                  <CopyField value={created.credentials.loginUrl} label="Sign-in page" mono={false} />
                </div>
                <p className="text-xs text-gray-500">
                  Valid until <span className="tabular-nums">{formatDateTime(created.credentials.expiresAt)}</span>. The admin must choose their own password at first sign-in. If it expires, use <em>Reset password</em> on the agency's Users tab.
                </p>
              </div>
            </>
          )}
        </div>

        <div className="mt-8 flex flex-wrap justify-center gap-2 border-t border-gray-100 pt-6">
          <Link to={PATHS.B2B_PARTNER_DETAIL(created.id)}><Button>Open agency</Button></Link>
          <Button variant="outline" onClick={onAnother}>Create another</Button>
          <Link to={PATHS.B2B_PARTNERS}><Button variant="ghost">Back to partners</Button></Link>
        </div>
      </PageCard>
    </div>
  );
}

function NextSteps() {
  const steps = [
    { icon: Building2, title: "Agency is created as Active", body: "It can book straight away. Documents can be added later." },
    { icon: Mail, title: "Admin gets a welcome email", body: "With their login email and a temporary password (valid 72 hours). They set their own password at first sign-in." },
    { icon: ShieldCheck, title: "Admin invites their team", body: "Booking agents, finance and others are added from the partner portal." },
  ];
  return (
    <PageCard padding="sm" className="p-5">
      <h3 className="mb-4 text-sm font-semibold text-gray-900">What happens next</h3>
      <ol className="space-y-4">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <s.icon className="h-4 w-4" />
              <span className="absolute -right-1 -top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">{i + 1}</span>
            </span>
            <div><p className="text-sm font-medium text-gray-900">{s.title}</p><p className="text-xs leading-relaxed text-gray-500">{s.body}</p></div>
          </li>
        ))}
      </ol>
    </PageCard>
  );
}

/** Staff onboarding of an agency (existing partners, offline sign-ups). */
export default function B2BPartnerCreatePage() {
  const navigate = useNavigate();
  const canCreate = usePermission("create:b2b_partner");
  const create = useCreatePartner();
  const [contacts, setContacts] = useState<PartnerContact[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const { register, handleSubmit, control, reset, setError, setValue, getValues, formState: { errors, isDirty } } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: DEFAULTS, mode: "onTouched" });

  const [legalName, tradeName, agencyEmail, adminEmail] = useWatch({ control, name: ["legalName", "tradeName", "email", "adminEmail"] });

  useEffect(() => { document.title = `Create agency | ${COMPANY_INFO.name} Admin`; }, []);

  // Warn before closing the tab with unsaved input.
  useEffect(() => {
    if (!isDirty || created) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty, created]);

  if (!canCreate) return <Navigate to={PATHS.B2B_PARTNERS} replace />;

  const busy = create.isPending;

  const onSubmit = (v: FormValues) => {
    setFormError(null);
    const contactProblem = validateContacts(contacts);
    if (contactProblem) return setFormError(contactProblem);
    const cleaned = cleanContacts(contacts);
    const opt = (s: string | null | undefined) => (s && s.trim() ? s.trim() : undefined);
    create.mutate(
      {
        legalName: v.legalName, email: v.email, country: canonicalCountry(v.country) ?? v.country,
        adminFirstName: v.adminFirstName, adminLastName: v.adminLastName, adminEmail: v.adminEmail,
        tradeName: opt(v.tradeName), phone: opt(v.phone), website: v.website.trim() ? normalizeWebsite(v.website) ?? undefined : undefined, city: opt(v.city), address: opt(v.address), taxOrRegNumber: opt(v.taxOrRegNumber),
        currency: v.currency,
        ...(cleaned.length ? { contacts: cleaned.map((c) => ({ name: c.name.trim(), designation: c.designation.trim(), phone: opt(c.phone), email: opt(c.email), isPrimary: c.isPrimary })) } : {}),
      },
      {
        onSuccess: (r) => {
          setCreated({ id: r.data.partner.id, code: r.data.partner.partnerCode, name: r.data.partner.legalName, credentials: r.data.credentials });
          scrollToTop();
        },
        onError: (e) => {
          // Put server validation errors on their fields; duplicate email / tax number arrive as a 409 message.
          const fields = getFieldErrors(e) ?? [];
          fields.forEach((f) => { if (f.field && f.field in DEFAULTS) setError(f.field as keyof FormValues, { message: f.message }); });
          const msg = getErrorMessage(e);
          if (/email already exists/i.test(msg)) setError("adminEmail", { message: msg });
          if (/tax \/ registration/i.test(msg)) setError("taxOrRegNumber", { message: msg });
          setFormError(msg);
          scrollToTop();
        },
      },
    );
  };

  const startOver = () => { reset(DEFAULTS); setContacts([]); setCreated(null); setFormError(null); };

  return (
    <div>
      <PageHeader title={created ? "Agency created" : "Create agency"} backHref={PATHS.B2B_PARTNERS} breadcrumbs={[{ label: "B2B Partners", href: PATHS.B2B_PARTNERS }, { label: created ? created.code : "New agency" }]} />

      {created ? <SuccessView created={created} onAnother={startOver} /> : (
        <form noValidate onSubmit={handleSubmit(onSubmit)}>
          {formError && <div className="mb-4"><Alert variant="error" title="Could not create the agency" message={formError} onClose={() => setFormError(null)} /></div>}

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-w-0 space-y-6">
              <PageCard>
                <div className="space-y-6">
                  <FormSection title="Agency" description="The business as it appears on its registration documents and invoices.">
                    <Input label="Legal name" required autoFocus placeholder="e.g. Himalayan Trails Pvt. Ltd." error={errors.legalName?.message} {...register("legalName")} />
                    <Input label="Trade name" placeholder="Name they trade under, if different" error={errors.tradeName?.message} {...register("tradeName")} />
                    <Input label="Agency email" type="email" required placeholder="bookings@agency.com" hint="Used for invoices and account notices" error={errors.email?.message} {...register("email")} />
                    <Input label="Phone" type="tel" placeholder="+977 98XXXXXXXX" error={errors.phone?.message} {...register("phone")} />
                    <Input label="Website" placeholder="https://agency.com" error={errors.website?.message} {...register("website")} />
                    <Input label="Tax / registration no." placeholder="PAN, VAT or company reg. no." hint="Must be unique across agencies" error={errors.taxOrRegNumber?.message} {...register("taxOrRegNumber")} />
                  </FormSection>

                  <FormSection title="Location">
                    <Input label="Country" required list="b2b-countries" placeholder="Start typing…" error={errors.country?.message} {...register("country")} />
                    <Input label="City" placeholder="e.g. Kathmandu" error={errors.city?.message} {...register("city")} />
                    <div className="sm:col-span-2"><Textarea label="Address" rows={2} placeholder="Street, area, postal code" error={errors.address?.message} {...register("address")} /></div>
                    <datalist id="b2b-countries">{COUNTRIES.map((c) => <option key={c} value={c} />)}</datalist>
                  </FormSection>

                  <FormSection title="Commercial terms" description="The agency books, pays and holds its wallet in this one currency. Set its package prices in the same currency on the Pricing tab.">
                    <Select label="Settlement currency" required options={[{ value: "NPR", label: "NPR · Nepalese rupee" }, { value: "INR", label: "INR · Indian rupee" }, { value: "USD", label: "USD · US dollar" }]} hint="Can only be changed while the wallet balance is zero" error={errors.currency?.message} {...register("currency")} />
                  </FormSection>
                </div>
              </PageCard>

              <PageCard>
                <FormSection title="First agency admin" description="This person manages the agency's portal account and invites the rest of their team." columns={2}>
                  <Input label="First name" required leftIcon={<UserRound className="h-4 w-4" />} error={errors.adminFirstName?.message} {...register("adminFirstName")} />
                  <Input label="Last name" required error={errors.adminLastName?.message} {...register("adminLastName")} />
                  <div className="sm:col-span-2">
                    <Input label="Login email" type="email" required leftIcon={<Mail className="h-4 w-4" />} placeholder="name@agency.com" hint="They sign in with this email. It must not belong to another account." error={errors.adminEmail?.message} {...register("adminEmail")} />
                    {agencyEmail && !adminEmail && (
                      <button type="button" className="mt-1.5 text-xs font-medium text-indigo-600 hover:underline" onClick={() => setValue("adminEmail", getValues("email"), { shouldValidate: true, shouldDirty: true })}>Use agency email ({agencyEmail})</button>
                    )}
                  </div>
                </FormSection>
              </PageCard>

              <PageCard>
                <FormSection title="Contact persons" description="Optional. People our team can reach at the agency: owner, accounts, operations. One is marked primary." columns={2}>
                  <div className="sm:col-span-2"><PartnerContactsEditor value={contacts} onChange={setContacts} disabled={busy} /></div>
                </FormSection>
              </PageCard>
            </div>

            <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
              <PageCard padding="sm" className="p-5">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Preview</p>
                <div className="flex items-center gap-3">
                  <AgencyMark name={legalName || "New agency"} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-gray-900">{legalName || "New agency"}</p>
                    <p className="truncate text-xs text-gray-500">{tradeName || "Partner code assigned on save"}</p>
                  </div>
                </div>
              </PageCard>
              <NextSteps />
            </aside>
          </div>

          <div className="sticky bottom-0 z-20 mt-6 rounded-2xl border border-[#efe6da] bg-white/95 shadow-[0_-6px_24px_rgba(6,74,112,0.08)] backdrop-blur">
            <div className="flex items-center justify-between gap-3 px-5 py-3">
              <p className="hidden text-xs text-gray-500 sm:block"><span className="text-red-500">*</span> Required fields</p>
              <div className="ml-auto flex gap-2">
                <Button type="button" variant="secondary" disabled={busy} onClick={() => navigate(PATHS.B2B_PARTNERS)}>Cancel</Button>
                <Button type="submit" isLoading={busy}>Create agency</Button>
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
