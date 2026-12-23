"use client";

import { useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { staff, useAction, useQuery, type Page } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, Centered, Input, Select, Spinner } from "../components/ui";
import { FormPage, Section } from "../components/FormPage";
import { useCan } from "../components/session";
import type { AdminAllotment, LookupDeparture } from "../types";
import { Needs, PackageSelect, PartnerSelect, useDepartures } from "./common";

const BACK = "/b2b/ops/allotments";

interface Draft { partnerId: string; packageId: string; departureId: string; allocatedSeats: string; releaseBeforeHours: string; isActive: boolean }

export function AllotmentCreate() { return <Needs perm="update:b2b_allotment"><AllotmentEditor /></Needs>; }
export function AllotmentEdit() { return <Needs perm="read:b2b_allotment"><AllotmentLoader /></Needs>; }

function AllotmentLoader() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery<AdminAllotment>(`ops-allotment:${id}`, () => staff.get<AdminAllotment>(`allotments/${id}`));
  if (q.error) return <Alert variant="error">{q.error}</Alert>;
  if (!q.data) return <Centered><Spinner /></Centered>;
  return <AllotmentEditor allotment={q.data} />;
}

function AllotmentEditor({ allotment }: { allotment?: AdminAllotment }) {
  const router = useRouter();
  const canWrite = useCan("update:b2b_allotment");
  const upsert = useAction((body: unknown) => staff.send("PUT", "allotments", body).then(() => true as const));
  const [d, setD] = useState<Draft>(() => allotment
    ? { partnerId: allotment.partnerId, packageId: allotment.departure.package.id, departureId: allotment.departureId, allocatedSeats: String(allotment.allocatedSeats), releaseBeforeHours: String(allotment.releaseBeforeHours), isActive: allotment.isActive }
    : { partnerId: "", packageId: "", departureId: "", allocatedSeats: "1", releaseBeforeHours: "72", isActive: true });
  const [localError, setLocalError] = useState<string | null>(null);
  const deps = useDepartures(d.packageId);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const locked = !!allotment;

  const submit = async () => {
    setLocalError(null);
    if (!d.partnerId || !d.departureId) return setLocalError("Choose a partner, package and departure.");
    if (!(Number(d.allocatedSeats) >= 0) || d.allocatedSeats === "") return setLocalError("Enter the number of allocated seats.");
    if (await upsert.run({ partnerId: d.partnerId, departureId: d.departureId, allocatedSeats: Number(d.allocatedSeats), releaseBeforeHours: Number(d.releaseBeforeHours), isActive: d.isActive })) router.push(BACK);
  };

  return (
    <FormPage
      title={allotment ? "Edit allotment" : "New allotment"}
      subtitle={allotment ? `${allotment.partner.legalName} · ${allotment.departure.package.title}` : "Reserve seats on one departure for one partner."}
      crumbs={[{ label: "Allotments", href: BACK }, { label: allotment ? "Edit" : "New" }]}
      error={localError ?? upsert.error} notice={canWrite ? undefined : "You can view this allotment but not change it."}
      canWrite={canWrite} backHref={BACK} saveLabel={allotment ? "Save changes" : "Create allotment"} saving={upsert.pending} onSave={submit}
      side={<label className="flex items-start gap-2.5 text-sm"><input type="checkbox" className="mt-0.5" checked={d.isActive} onChange={() => set("isActive", !d.isActive)} /><span><span className="font-medium text-neutral-900">Active</span><span className="block text-xs text-neutral-500">Inactive allotments don&apos;t reserve seats.</span></span></label>}
    >
      <Section title="Partner & departure" hint={locked ? "These can't be changed after the allotment is created." : "A dedicated block reserves seats for one partner until its release window opens."}>
        <div className="grid gap-4 sm:grid-cols-2">
          <PartnerSelect label="Partner" value={d.partnerId} disabled={locked} onChange={(e) => set("partnerId", e.target.value)} />
          <PackageSelect label="Package" value={d.packageId} disabled={locked} onChange={(e) => setD((x) => ({ ...x, packageId: e.target.value, departureId: "" }))} />
          <div className="sm:col-span-2">
            <Select label="Departure" value={d.departureId} placeholder={d.packageId ? "Select departure" : "Choose a package first"} disabled={locked || !d.packageId}
              options={(deps.data?.items ?? []).map((x) => ({ value: x.id, label: `${formatDate(x.departureDate)} · capacity ${x.totalSeats ?? "untracked"}` }))} onChange={(e) => set("departureId", e.target.value)} />
          </div>
        </div>
      </Section>
      <Section title="Seats & release" hint="Unused seats return to the shared pool once the release window opens.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Allocated seats" type="number" min={0} value={d.allocatedSeats} onChange={(e) => set("allocatedSeats", e.target.value)} />
          <Input label="Release (hours before departure)" type="number" min={0} value={d.releaseBeforeHours} onChange={(e) => set("releaseBeforeHours", e.target.value)} />
        </div>
      </Section>
    </FormPage>
  );
}

export function CapacityEdit() { return <Needs perm="update:travel"><CapacityLoader /></Needs>; }

function CapacityLoader() {
  const { id, packageId } = useParams<{ id: string; packageId: string }>();
  const deps = useQuery<Page<LookupDeparture>>(`ops-deps:${packageId}`, () => staff.get<Page<LookupDeparture>>("lookup/departures", { packageId, perPage: 100 }));
  const dep = deps.data?.items.find((x) => x.id === id);
  if (deps.error) return <Alert variant="error">{deps.error}</Alert>;
  if (!deps.data) return <Centered><Spinner /></Centered>;
  if (!dep) return <Alert variant="error">Departure not found.</Alert>;
  return <CapacityEditor departure={dep} />;
}

function CapacityEditor({ departure }: { departure: LookupDeparture }) {
  const router = useRouter();
  // Opened from Departures & manifests → return there; otherwise back to Allotments.
  const fromDepartures = useSearchParams().get("from") === "departures";
  const back = fromDepartures ? "/b2b/ops/departures" : BACK;
  const save = useAction((body: unknown) => staff.send("PATCH", `departure-capacity/${departure.id}`, body).then(() => true as const));
  const [totalSeats, setTotalSeats] = useState(departure.totalSeats?.toString() ?? "");
  const [cutoffHours, setCutoffHours] = useState(String(departure.cutoffHours ?? 0));
  const submit = async () => { if (await save.run({ totalSeats: totalSeats === "" ? null : Number(totalSeats), cutoffHours: Number(cutoffHours) })) router.push(back); };
  return (
    <FormPage
      title={`Capacity · ${formatDate(departure.departureDate)}`}
      subtitle={`Booked ${departure.bookedSeats ?? 0}`}
      crumbs={[fromDepartures ? { label: "Departures", href: back } : { label: "Allotments", href: back }, { label: "Capacity" }]}
      error={save.error} backHref={back} saveLabel="Save capacity" saving={save.pending} onSave={submit}
    >
      <Section title="Seats & cut-off" hint="Leave capacity blank to keep this departure uncapped. It can't drop below seats already booked or reserved by allotments.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Total seats" type="number" min={0} value={totalSeats} onChange={(e) => setTotalSeats(e.target.value)} hint="Blank = not tracked" />
          <Input label="Cut-off (hours before the departure date; 0 = book until the day before)" type="number" min={0} value={cutoffHours} onChange={(e) => setCutoffHours(e.target.value)} />
        </div>
      </Section>
    </FormPage>
  );
}
