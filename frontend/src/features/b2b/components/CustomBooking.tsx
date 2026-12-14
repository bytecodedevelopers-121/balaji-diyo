"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { portal, useAction, useQuery } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, Btn, Card, Centered, Input, PageHeader, Spinner, Textarea } from "./ui";
import { useCanBook } from "./session";
import { TravellerFields, cleanTravellers, resizeTravellers, validateTravellers } from "./TravellerFields";
import type { AnyB2BBooking, CatalogPackageDetail, TravellerInput } from "../types";

/** Step 1 → step 2 hand-off. Kept in sessionStorage so the client-details page is a real page, and survives a refresh. */
const KEY = "b2b-custom-booking-draft";
interface Draft {
  packageId: string; packageTitle: string; startDate: string; endDate: string; pax: number;
  arrivalDate: string; arrivalFlightNo: string; departureDate: string; departureFlightNo: string;
  airportPickup: boolean; airportDropoff: boolean; travelInsurance: boolean; specialRequirement: string;
}
const loadDraft = (): Draft | null => { try { const v = sessionStorage.getItem(KEY); return v ? (JSON.parse(v) as Draft) : null; } catch { return null; } };
const Check = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <label className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}</label>
);

/** Step 1: package + travel details for a custom itinerary. */
export function CustomBookingDetails() {
  const router = useRouter();
  const canBook = useCanBook();
  const packageId = useSearchParams().get("packageId") ?? "";
  const pkg = useQuery<CatalogPackageDetail>(packageId ? `catalog-detail:${packageId}` : null, () => portal.get(`packages/${packageId}`));
  const [d, setD] = useState<Omit<Draft, "packageId" | "packageTitle">>({
    startDate: "", endDate: "", pax: 1, arrivalDate: "", arrivalFlightNo: "", departureDate: "", departureFlightNo: "",
    airportPickup: false, airportDropoff: false, travelInsurance: false, specialRequirement: "",
  });
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const saved = loadDraft();
    if (saved && saved.packageId === packageId) { const { packageId: _a, packageTitle: _b, ...rest } = saved; setD(rest); }
  }, [packageId]);
  const set = (patch: Partial<typeof d>) => setD((p) => ({ ...p, ...patch }));

  if (!packageId) return <Alert variant="warning">Pick a package first from the <Link href="/b2b/packages" className="underline">packages</Link> list.</Alert>;
  if (pkg.loading) return <Centered><Spinner /></Centered>;
  if (pkg.error || !pkg.data) return <Alert variant="error">{pkg.error ?? "Package not found"}</Alert>;
  if (!canBook) return <Alert variant="warning">Your role can&apos;t create bookings.</Alert>;

  const next = () => {
    setError(null);
    if (!d.startDate) return setError("Choose the travel start date.");
    if (d.startDate < new Date().toISOString().slice(0, 10)) return setError("The start date can't be in the past.");
    if (d.endDate && d.endDate < d.startDate) return setError("The end date must be on or after the start date.");
    if (!Number.isInteger(d.pax) || d.pax < 1 || d.pax > 500) return setError("Number of clients must be between 1 and 500.");
    const draft: Draft = { packageId, packageTitle: pkg.data!.title, ...d };
    sessionStorage.setItem(KEY, JSON.stringify(draft));
    router.push("/b2b/custom-booking/clients");
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Custom booking" back={{ href: `/b2b/packages/${packageId}`, label: "Package" }} crumbs={[{ label: "Packages", href: "/b2b/packages" }, { label: pkg.data.title, href: `/b2b/packages/${packageId}` }, { label: "Custom booking" }]} />
      {error && <Alert variant="error" onClose={() => setError(null)}>{error}</Alert>}
      <Card>
        <h2 className="mb-1 font-semibold text-neutral-900">Step 1 of 2 · Travel details</h2>
        <p className="mb-3 text-sm text-neutral-600">Package: <span className="font-medium text-neutral-900">{pkg.data.title}</span>. Next you&apos;ll enter each client&apos;s details.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label="Start date" type="date" required value={d.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          <Input label="End date" type="date" value={d.endDate} onChange={(e) => set({ endDate: e.target.value })} />
          <Input label="Number of clients" type="number" min={1} max={500} required value={String(d.pax)} onChange={(e) => set({ pax: Number(e.target.value) })} />
          <Input label="Arrival date" type="date" value={d.arrivalDate} onChange={(e) => set({ arrivalDate: e.target.value })} />
          <Input label="Arrival flight no." value={d.arrivalFlightNo} onChange={(e) => set({ arrivalFlightNo: e.target.value })} />
          <div />
          <Input label="Departure date" type="date" value={d.departureDate} onChange={(e) => set({ departureDate: e.target.value })} />
          <Input label="Departure flight no." value={d.departureFlightNo} onChange={(e) => set({ departureFlightNo: e.target.value })} />
        </div>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
          <Check label="Airport pickup" checked={d.airportPickup} onChange={(v) => set({ airportPickup: v })} />
          <Check label="Airport drop-off" checked={d.airportDropoff} onChange={(v) => set({ airportDropoff: v })} />
          <Check label="Travel insurance" checked={d.travelInsurance} onChange={(v) => set({ travelInsurance: v })} />
        </div>
        <div className="mt-3"><Textarea label="Special requirements (optional)" value={d.specialRequirement} onChange={(e) => set({ specialRequirement: e.target.value })} /></div>
      </Card>
      <div><Btn onClick={next}>Continue to client details</Btn></div>
    </div>
  );
}

/** Step 2: one form per client, then submit the custom request linked to the chosen package and dates. */
export function CustomBookingClients() {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null | undefined>(undefined);
  useEffect(() => { setDraft(loadDraft()); }, []);
  const [travellers, setTravellers] = useState<TravellerInput[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const submit = useAction((body: Record<string, unknown>) => portal.send<AnyB2BBooking>("POST", "bookings/on-request", body));
  const rows = useMemo(() => resizeTravellers(travellers, draft?.pax ?? 0), [travellers, draft?.pax]);

  if (draft === undefined) return <Centered><Spinner /></Centered>;
  if (!draft) return <Alert variant="warning">Start from the <Link href="/b2b/packages" className="underline">packages</Link> list and choose a package for a custom booking.</Alert>;

  const send = async () => {
    setFormError(null);
    const problem = validateTravellers(rows) ?? rows.map((t, i) => (t.gender?.trim() ? null : `Traveller ${i + 1}: gender is required for custom bookings.`)).find(Boolean);
    if (problem) return setFormError(problem);
    const opt = (k: string, v: string) => (v.trim() ? { [k]: v.trim() } : {});
    const r = await submit.run({
      kind: "CUSTOM", packageId: draft.packageId, startDate: draft.startDate, ...opt("endDate", draft.endDate),
      ...opt("arrivalDate", draft.arrivalDate), ...opt("arrivalFlightNo", draft.arrivalFlightNo),
      ...opt("departureDate", draft.departureDate), ...opt("departureFlightNo", draft.departureFlightNo),
      airportPickup: draft.airportPickup, airportDropoff: draft.airportDropoff, travelInsurance: draft.travelInsurance,
      ...opt("specialRequirement", draft.specialRequirement), fundingMethod: "WALLET", travellers: cleanTravellers(rows),
    });
    if (r) { sessionStorage.removeItem(KEY); router.push(`/b2b/bookings/${r.id}`); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Client details" back={{ href: `/b2b/custom-booking?packageId=${draft.packageId}`, label: "Travel details" }} crumbs={[{ label: "Packages", href: "/b2b/packages" }, { label: "Custom booking", href: `/b2b/custom-booking?packageId=${draft.packageId}` }, { label: "Client details" }]} />
      {(formError ?? submit.error) && <Alert variant="error" onClose={() => { setFormError(null); submit.clearError(); }}>{formError ?? submit.error}</Alert>}
      <Card>
        <h2 className="mb-2 font-semibold text-neutral-900">Step 2 of 2 · Your booking</h2>
        <dl className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
          <div className="flex justify-between"><dt className="text-neutral-600">Package</dt><dd className="font-medium">{draft.packageTitle}</dd></div>
          <div className="flex justify-between"><dt className="text-neutral-600">Travel dates</dt><dd className="font-medium">{formatDate(draft.startDate)}{draft.endDate ? ` – ${formatDate(draft.endDate)}` : ""}</dd></div>
          <div className="flex justify-between"><dt className="text-neutral-600">Clients</dt><dd className="font-medium">{draft.pax}</dd></div>
        </dl>
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold text-neutral-900">Clients</h2>
        <TravellerFields travellers={rows} onChange={setTravellers} disabled={submit.pending} />
      </Card>
      <div className="flex items-center gap-3">
        <Btn onClick={send} loading={submit.pending}>Submit custom request</Btn>
        <p className="text-xs text-neutral-500">Our team reviews the request and sets the price. Nothing is charged until it&apos;s approved.</p>
      </div>
    </div>
  );
}
