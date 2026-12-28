"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { portal, useAction, useQuery } from "../lib/api";
import { formatDate } from "../lib/format";
import { BookingStatusBadge } from "./badges";
import { useClientActions } from "./ClientActions";
import { ID_TYPES } from "./TravellerFields";
import { FormPage, Section } from "./FormPage";
import { Alert, Badge, Btn, Card, Centered, Input, Select, Spinner } from "./ui";
import { CountryFields } from "./CountryFields";
import { useCan } from "./session";
import type { ClientDetail, IdType, TravellerInput } from "../types";

const BACK = "/b2b/clients";
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "");

/** One saved client: edit their details on this page, see their trips, archive / restore / delete. */
export function ClientDetailView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: c, error, loading, reload } = useQuery<ClientDetail>(`client:${id}`, () => portal.get(`clients/${id}`));
  const { actionsFor, dialogs } = useClientActions({ onChanged: (kind) => (kind === "delete" ? router.replace(BACK) : reload()) });
  if (loading) return <Centered><Spinner /></Centered>;
  if (error || !c) return <Alert variant="error">{error ?? "Client not found"}</Alert>;
  const ref = { id: c.id, fullName: c.fullName, status: c.status, canArchive: c.canArchive };
  const lifecycle = actionsFor(ref).filter((a) => a.label !== "Edit" && !a.hidden);
  return (
    <>
      <ClientForm c={c} lifecycle={lifecycle} onSaved={reload} />
      {dialogs}
    </>
  );
}

function ClientForm({ c, lifecycle, onSaved }: { c: ClientDetail; lifecycle: ReturnType<ReturnType<typeof useClientActions>["actionsFor"]>; onSaved: () => void }) {
  const canEdit = useCan("create:portal_traveller") && c.status === "ACTIVE";
  const save = useAction((body: Record<string, unknown>) => portal.send("PATCH", `clients/${c.id}`, body), { success: "Client saved" });
  const [f, setF] = useState<TravellerInput>({
    fullName: c.fullName, email: c.email, gender: c.gender ?? "", nationality: c.nationality, countryCode: c.countryCode, mobileNumber: c.mobileNumber ?? "", passportNo: c.passportNo ?? "",
    dateOfBirth: day(c.dateOfBirth), passportExpiry: day(c.passportExpiry), idType: c.idType ?? undefined, emergencyContact: c.emergencyContact ?? "", dietary: c.dietary ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const up = (p: Partial<TravellerInput>) => setF((s) => ({ ...s, ...p }));

  const submit = async () => {
    setError(null);
    if (!f.fullName.trim()) return setError("Enter the full name as on the passport.");
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setError("Enter a valid email.");
    if (f.nationality.trim().length < 2) return setError("Enter the nationality.");
    if (!f.mobileNumber?.trim()) return setError("Enter the mobile number.");
    if (!f.passportNo?.trim()) return setError("Enter the passport / ID number.");
    const body = {
      fullName: f.fullName.trim(), email: f.email.trim(), gender: f.gender ?? "", nationality: f.nationality.trim(), countryCode: f.countryCode.trim(), mobileNumber: f.mobileNumber.trim(),
      passportNo: f.passportNo.trim(), dateOfBirth: f.dateOfBirth || null, passportExpiry: f.passportExpiry || null, idType: f.idType ?? null,
      emergencyContact: f.emergencyContact?.trim() ?? "", dietary: f.dietary ?? "",
    };
    if (await save.run(body)) onSaved();
  };

  return (
    <FormPage
      title={c.fullName}
      subtitle={c.email}
      crumbs={[{ label: "Clients", href: BACK }, { label: c.fullName }]}
      action={<Badge label={c.status === "ARCHIVED" ? "Archived" : "Active"} color={c.status === "ARCHIVED" ? "gray" : "green"} />}
      error={error ?? save.error}
      notice={c.status === "ARCHIVED" ? "This client is archived. Restore them to edit their details." : canEdit ? undefined : "You can view this client but not change their details."}
      canWrite={canEdit} backHref={BACK} saveLabel="Save changes" saving={save.pending} onSave={submit}
      extra={
        <>
          <Card className="p-5">
            <h2 className="font-semibold text-neutral-900">Trips</h2>
            <p className="mt-0.5 text-xs text-neutral-500">Every booking this client travelled on</p>
            {c.trips.length === 0 ? <p className="mt-3 text-sm text-neutral-500">No bookings yet.</p> : (
              <ul className="mt-3 divide-y divide-(--b2b-hairline)">
                {c.trips.map((t) => (
                  <li key={t.bookingId} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <Link href={`/b2b/bookings/${t.bookingId}`} className="font-mono text-sm font-medium text-(--b2b-accent) hover:underline">{t.reference}</Link>
                      <p className="truncate text-xs text-neutral-600">{t.packageTitle ?? "—"}</p>
                      <p className="text-xs text-neutral-400">{formatDate(t.startDate)}</p>
                    </div>
                    {t.status && <BookingStatusBadge status={t.status} />}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {(lifecycle.length > 0 || !c.canArchive) && (
            <Card className="space-y-3 p-5">
              <h2 className="font-semibold text-neutral-900">Manage</h2>
              {!c.canArchive && c.status === "ACTIVE" && <p className="text-xs text-neutral-500">This client is on an open booking, so archiving is unavailable until it is completed or cancelled.</p>}
              <div className="flex flex-col gap-2">
                {lifecycle.map((a) => (
                  <Btn key={a.label} variant={a.tone === "danger" ? "danger" : "outline"} size="sm" disabled={a.disabled} title={a.disabled ? a.reason : undefined} onClick={a.onClick}>
                    {a.label.startsWith("Archive") ? <Archive className="size-4" aria-hidden="true" /> : a.label.startsWith("Restore") ? <ArchiveRestore className="size-4" aria-hidden="true" /> : <Trash2 className="size-4" aria-hidden="true" />}
                    {a.label}
                  </Btn>
                ))}
              </div>
            </Card>
          )}
        </>
      }
    >
      <Section title="Personal details" hint="As they appear on the passport.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Input label="Full name" required value={f.fullName} onChange={(e) => up({ fullName: e.target.value })} /></div>
          <Select label="Gender" value={f.gender ?? ""} placeholder="—" options={[{ value: "Female", label: "Female" }, { value: "Male", label: "Male" }, { value: "Other", label: "Other" }]} onChange={(e) => up({ gender: e.target.value })} />
          <Input label="Date of birth" type="date" value={f.dateOfBirth ?? ""} onChange={(e) => up({ dateOfBirth: e.target.value })} />
          <CountryFields nationality={f.nationality} countryCode={f.countryCode} onChange={up} />
        </div>
      </Section>
      <Section title="Contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Email" type="email" required value={f.email} onChange={(e) => up({ email: e.target.value })} />
          <Input label="Mobile" type="tel" required maxLength={30} value={f.mobileNumber ?? ""} onChange={(e) => up({ mobileNumber: e.target.value })} />
          <div className="sm:col-span-2"><Input label="Emergency contact" value={f.emergencyContact ?? ""} onChange={(e) => up({ emergencyContact: e.target.value })} hint="Name and phone" /></div>
        </div>
      </Section>
      <Section title="Identity & preferences">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="ID type" value={f.idType ?? ""} placeholder="—" options={ID_TYPES} onChange={(e) => up({ idType: (e.target.value || undefined) as IdType | undefined })} />
          <Input label="Passport / ID no." required maxLength={40} value={f.passportNo ?? ""} onChange={(e) => up({ passportNo: e.target.value })} />
          <Input label="Passport expiry" type="date" value={f.passportExpiry ?? ""} onChange={(e) => up({ passportExpiry: e.target.value })} hint="Must be valid 6 months after the trip" />
          <Select label="Dietary" value={f.dietary ?? ""} placeholder="—" options={["Vegetarian", "Jain", "Vegan", "No onion / garlic", "Halal", "Other"].map((v) => ({ value: v, label: v }))} onChange={(e) => up({ dietary: e.target.value })} />
        </div>
      </Section>
    </FormPage>
  );
}
