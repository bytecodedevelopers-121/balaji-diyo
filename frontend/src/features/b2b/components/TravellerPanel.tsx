"use client";

import { useState } from "react";
import { portal, useAction } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, Badge, Btn, Card, Input, Modal, Select } from "./ui";
import { CountryFields } from "./CountryFields";
import { TravellerDetailFields } from "./TravellerFields";
import { DOC_ACCEPT, DOC_NAME_MAX, MAX_DOC_BYTES, PASSPORT_NOTE } from "./TravellerDocuments";
import { TRAVELLER_DOC_LABELS, travellerDocLabel, type AnyB2BBooking, type BookingTraveller, type TravellerDocType, type TravellerInput } from "../types";

const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : "");

function UploadModal({ bookingId, t, initial, onClose, onDone }: { bookingId: string; t: BookingTraveller; initial: TravellerDocType; onClose: () => void; onDone: () => void }) {
  const [docType, setDocType] = useState<TravellerDocType>(initial);
  const [name, setName] = useState("");
  const custom = docType === "OTHER";
  const [file, setFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const send = useAction((form: FormData) => portal.upload(`bookings/${bookingId}/travellers/${t.id}/documents`, form), { success: "Document uploaded" });
  const options = (Object.keys(TRAVELLER_DOC_LABELS) as TravellerDocType[]).map((v) => ({ value: v, label: TRAVELLER_DOC_LABELS[v] }));

  const submit = async () => {
    setFormError(null);
    if (custom && !name.trim()) return setFormError("Enter a document name.");
    if (!file) return setFormError("Choose a file.");
    if (file.size > MAX_DOC_BYTES) return setFormError("The file is larger than 10 MB.");
    const form = new FormData();
    form.append("docType", docType);
    if (custom) form.append("name", name.trim());
    form.append("file", file);
    if (await send.run(form)) { onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={`Upload for ${t.fullName}`} footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn onClick={submit} loading={send.pending}>Upload</Btn></div>}>
      <div className="space-y-3">
        {(formError ?? send.error) && <Alert variant="error">{formError ?? send.error}</Alert>}
        <Select label="Document" value={docType} options={options} onChange={(e) => setDocType(e.target.value as TravellerDocType)} hint={custom ? undefined : "Uploading the same type again replaces the earlier file."} />
        {custom && <Input label="Document name" required maxLength={DOC_NAME_MAX} placeholder="e.g. Travel insurance" value={name} onChange={(e) => setName(e.target.value)} />}
        <div>
          <label htmlFor="trav-doc" className="mb-1.5 block text-sm font-medium text-neutral-700">File</label>
          <input id="trav-doc" type="file" accept={custom ? undefined : DOC_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm text-neutral-700 file:mr-3 file:rounded-lg file:border-0 file:bg-neutral-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-neutral-200" />
          <p className="mt-1 text-xs text-neutral-500">{custom ? "Any file type" : "PDF, JPG, PNG or WebP"} · max 10 MB</p>
        </div>
      </div>
    </Modal>
  );
}

export type EditableTraveller = Pick<BookingTraveller, "fullName" | "email" | "gender" | "nationality" | "countryCode" | "mobileNumber" | "passportNo" | "dateOfBirth" | "passportExpiry" | "idType" | "emergencyContact" | "dietary">;

/** Edit form shared by a booking's traveller and a saved client; `path` is the PATCH endpoint. */
export function TravellerEditModal({ path, t, onClose, onDone }: { path: string; t: EditableTraveller; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<TravellerInput>({
    fullName: t.fullName, email: t.email, gender: t.gender ?? "", nationality: t.nationality, countryCode: t.countryCode, mobileNumber: t.mobileNumber ?? "", passportNo: t.passportNo ?? "",
    dateOfBirth: day(t.dateOfBirth), passportExpiry: day(t.passportExpiry), idType: t.idType ?? undefined, emergencyContact: t.emergencyContact ?? "", dietary: t.dietary ?? "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const save = useAction((body: Record<string, unknown>) => portal.send("PATCH", path, body), { success: "Details saved" });

  const submit = async () => {
    setFormError(null);
    if (!f.fullName.trim()) return setFormError("Enter the full name as on the passport.");
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setFormError("Enter a valid email.");
    if (f.nationality.trim().length < 2) return setFormError("Enter the nationality.");
    if (!f.mobileNumber?.trim()) return setFormError("Enter the mobile number.");
    if (!f.passportNo?.trim()) return setFormError("Enter the passport / ID number.");
    const body = {
      fullName: f.fullName.trim(), email: f.email.trim(), gender: f.gender ?? "", nationality: f.nationality.trim(), countryCode: f.countryCode.trim(), mobileNumber: f.mobileNumber.trim(),
      passportNo: f.passportNo.trim(), dateOfBirth: f.dateOfBirth || null, passportExpiry: f.passportExpiry || null, idType: f.idType ?? null,
      emergencyContact: f.emergencyContact?.trim() ?? "", dietary: f.dietary ?? "",
    };
    if (await save.run(body)) { onDone(); onClose(); }
  };
  const up = (p: Partial<TravellerInput>) => setF((s) => ({ ...s, ...p }));
  return (
    <Modal open onClose={onClose} wide title={`Details for ${t.fullName}`} footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn onClick={submit} loading={save.pending}>Save</Btn></div>}>
      <div className="space-y-4">
        {(formError ?? save.error) && <Alert variant="error">{formError ?? save.error}</Alert>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label="Full name" required value={f.fullName} onChange={(e) => up({ fullName: e.target.value })} />
          <Input label="Email" type="email" required value={f.email} onChange={(e) => up({ email: e.target.value })} />
          <Input label="Mobile" type="tel" required maxLength={30} value={f.mobileNumber ?? ""} onChange={(e) => up({ mobileNumber: e.target.value })} />
          <Input label="Passport / ID no." required maxLength={40} value={f.passportNo ?? ""} onChange={(e) => up({ passportNo: e.target.value })} />
          <CountryFields nationality={f.nationality} countryCode={f.countryCode} onChange={up} />
          <Select label="Gender" value={f.gender ?? ""} placeholder="—" options={[{ value: "Female", label: "Female" }, { value: "Male", label: "Male" }, { value: "Other", label: "Other" }]} onChange={(e) => up({ gender: e.target.value })} />
        </div>
        <TravellerDetailFields t={f} onChange={up} />
      </div>
    </Modal>
  );
}

/** Pilgrim details and documents for a booking: what is on file, what is missing for this trip, and the tools to fix it. */
export function TravellerPanel({ b, canEdit, onChanged }: { b: AnyB2BBooking; canEdit: boolean; onChanged: () => void }) {
  const awaitingPassport = b.travellers.filter((t) => t.identityMissing);
  const beforeApproval = b.b2bStatus === "PENDING_APPROVAL" || b.b2bStatus === "CHANGES_REQUESTED";
  const [upload, setUpload] = useState<{ t: BookingTraveller; type: TravellerDocType } | null>(null);
  const [edit, setEdit] = useState<BookingTraveller | null>(null);
  const [error, setError] = useState<string | null>(null);
  const remove = useAction((tid: string, docId: string) => portal.send("DELETE", `bookings/${b.id}/travellers/${tid}/documents/${docId}`), { success: "Document removed" });
  const view = (tid: string, docId: string) => portal.openFile(`bookings/${b.id}/travellers/${tid}/documents/${docId}/file`).catch((e: Error) => setError(e.message));

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-neutral-900">Travellers</h2>
        {b.docsReady && <Badge label={`${b.docsReady.ready} of ${b.docsReady.total} ready`} color={b.docsReady.ready === b.docsReady.total ? "green" : "yellow"} />}
      </div>
      {error && <div className="mb-3"><Alert variant="error" onClose={() => setError(null)}>{error}</Alert></div>}
      {beforeApproval && awaitingPassport.length > 0 && <div className="mb-3"><Alert variant="warning" title="Passport needed">{PASSPORT_NOTE} Still missing for {awaitingPassport.map((t) => t.fullName).join(", ")}.</Alert></div>}
      <ul className="divide-y divide-neutral-100">
        {b.travellers.map((t) => {
          const have = new Map((t.documents ?? []).map((d) => [d.docType, d]));
          const missing = t.missingDocs ?? [];
          return (
            <li key={t.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-neutral-900">{t.fullName} {t.isLead && <Badge label="Lead" color="blue" />} <span className="font-normal text-neutral-500">· {t.nationality}{t.mobileNumber ? ` · ${t.mobileNumber}` : ""}{t.dateOfBirth ? ` · born ${formatDate(t.dateOfBirth)}` : ""}</span></p>
                <div className="flex items-center gap-2">
                  {missing.length === 0 ? <Badge label="Documents complete" color="green" /> : <Badge label={`${missing.length} document${missing.length === 1 ? "" : "s"} missing`} color="orange" />}
                  {/* Custom requests have no edit endpoint for traveller details. */}
                  {canEdit && b.kind === "BOOKING" && <Btn size="sm" variant="outline" onClick={() => setEdit(t)}>Edit details</Btn>}
                  {canEdit && <Btn size="sm" variant="outline" onClick={() => setUpload({ t, type: missing[0] ?? (t.identityMissing ? "PASSPORT_FRONT" : "OTHER") })}>Upload</Btn>}
                </div>
              </div>
              {(t.issues ?? []).map((i) => <p key={i.code} className={`mt-1 text-xs ${i.severity === "blocker" ? "text-red-600" : "text-amber-700"}`}>{i.message}</p>)}
              <ul className="mt-2 flex flex-wrap gap-2 text-xs">
                {(t.requiredDocs ?? []).map((type) => {
                  const d = have.get(type);
                  return d ? (
                    <li key={type} className="flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-green-800">
                      <span aria-hidden="true">✓</span>{TRAVELLER_DOC_LABELS[type]}
                      <button type="button" className="ml-1 underline" onClick={() => void view(t.id, d.id)}>View</button>
                      {canEdit && type !== "PASSPORT_FRONT" && type !== "ID_PROOF" && <button type="button" className="text-red-600 hover:underline" onClick={async () => { await remove.run(t.id, d.id); onChanged(); }}>Remove</button>}
                    </li>
                  ) : (
                    <li key={type} className="rounded-full bg-neutral-100 px-2.5 py-1 text-neutral-600">{TRAVELLER_DOC_LABELS[type]} — missing</li>
                  );
                })}
                {(t.documents ?? []).filter((d) => !(t.requiredDocs ?? []).includes(d.docType)).map((d) => (
                  <li key={d.id} className="flex items-center gap-1 rounded-full bg-neutral-100 px-2.5 py-1 text-neutral-700">
                    {travellerDocLabel(d)}
                    <button type="button" className="ml-1 underline" onClick={() => void view(t.id, d.id)}>View</button>
                    {canEdit && <button type="button" className="text-red-600 hover:underline" onClick={async () => { await remove.run(t.id, d.id); onChanged(); }}>Remove</button>}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
      {upload && <UploadModal bookingId={b.id} t={upload.t} initial={upload.type} onClose={() => setUpload(null)} onDone={onChanged} />}
      {edit && <TravellerEditModal path={`bookings/${b.id}/travellers/${edit.id}`} t={edit} onClose={() => setEdit(null)} onDone={onChanged} />}
    </Card>
  );
}
