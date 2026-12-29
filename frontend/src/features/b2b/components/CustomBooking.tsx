"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { AlertTriangle, CalendarDays, Clock, Info, MapPin, Pencil, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { portal, useAction, useQuery } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, Btn, Input, Textarea } from "./ui";
import { useCan, useCanBook } from "./session";
import { FlowHeader, FlowLayout, FlowSection, PaxStepper, SummaryCard, SummaryRow, SummaryRows, tripEndDate } from "./BookingFlow";
import { TravellerFields, cleanTravellers, resizeTravellers, travellerErrors, validateTravellers } from "./TravellerFields";
import { uploadDraftDocuments } from "./TravellerDocuments";
import type { AnyB2BBooking, CatalogPackageDetail, TravellerInput } from "../types";

const RULES = { requireGender: true, requireDocuments: true };
const STEPS = ["Trip details", "Client details", "Submitted"];
const MAX_PAX = 500;

/** Step 1 → step 2 hand-off. Kept in sessionStorage so the client-details page is a real page, and survives a refresh. */
const KEY = "b2b-custom-booking-draft";
interface Draft {
  packageId: string; packageTitle: string; startDate: string; endDate: string; pax: number; specialRequirement: string;
  /** Shown in the step-2 summary; optional for drafts saved before they were added. */
  duration?: string; durationType?: string; destination?: string | null;
}
const parseDraft = (v: string | null): Draft | null => {
  if (!v) return null;
  try {
    const d = JSON.parse(v) as Partial<Draft>;
    return { ...d, packageId: d.packageId ?? "", packageTitle: d.packageTitle ?? "", startDate: d.startDate ?? "", endDate: d.endDate ?? "", pax: d.pax ?? 1, specialRequirement: d.specialRequirement ?? "" };
  } catch { return null; }
};

/** The saved draft's raw JSON: undefined while server-rendering, null when there is none. */
function useDraftJson(): string | null | undefined {
  return useSyncExternalStore(
    (cb) => { window.addEventListener("storage", cb); return () => window.removeEventListener("storage", cb); },
    () => sessionStorage.getItem(KEY),
    () => undefined,
  );
}

const todayIso = () => new Date().toISOString().slice(0, 10);
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const durationText = (duration?: string, type?: string) => (duration && type ? `${Number(duration)} ${type.toLowerCase()}` : null);

function PriceNote() {
  return (
    <div className="flex items-start gap-2 rounded-xl bg-blue-50/70 p-3 text-xs text-blue-900 ring-1 ring-inset ring-blue-100">
      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <p>Custom trips are priced by our team after review. You&apos;ll see the agreed price on the booking.</p>
    </div>
  );
}

/** Step 1: package + travel details for a custom itinerary. */
export function CustomBookingDetails() {
  const router = useRouter();
  const canBook = useCanBook();
  const packageId = useSearchParams().get("packageId") ?? "";
  const pkg = useQuery<CatalogPackageDetail>(packageId ? `catalog-detail:${packageId}` : null, () => portal.get(`packages/${packageId}`));
  const savedJson = useDraftJson();

  // Edits start from the saved draft for this package (coming back from step 2), else blank.
  const [edits, setEdits] = useState<Partial<Pick<Draft, "startDate" | "pax" | "specialRequirement">>>({});
  const [paxText, setPaxText] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const saved = useMemo(() => { const d = parseDraft(savedJson ?? null); return d && d.packageId === packageId ? d : null; }, [savedJson, packageId]);
  const d = { startDate: saved?.startDate ?? "", pax: saved?.pax ?? 1, specialRequirement: saved?.specialRequirement ?? "", ...edits };
  const set = (patch: Partial<typeof d>) => setEdits((p) => ({ ...p, ...patch }));

  if (!packageId) return <Empty>Pick a package first, then choose <span className="font-medium">Request custom dates</span>.</Empty>;
  if (pkg.loading) return <PageSkeleton />;
  if (pkg.error || !pkg.data) return <Empty error>{pkg.error ?? "This package isn't available."}</Empty>;
  if (!canBook) return <Empty>Your role can view packages but not create bookings. Ask your agency admin for booking access.</Empty>;
  const p = pkg.data;

  const endDate = tripEndDate(d.startDate, p.duration, p.durationType);
  const dateError = !d.startDate ? "Choose the start date" : d.startDate < todayIso() ? "The start date can't be in the past" : undefined;
  const paxValid = Number.isInteger(d.pax) && d.pax >= 1 && d.pax <= MAX_PAX;

  const next = () => {
    setTried(true);
    if (dateError || !paxValid) return;
    const draft: Draft = { packageId, packageTitle: p.title, endDate, duration: p.duration, durationType: p.durationType, destination: p.facts?.destination ?? null, ...d };
    sessionStorage.setItem(KEY, JSON.stringify(draft));
    router.push("/b2b/custom-booking/clients");
  };

  return (
    <>
      <FlowHeader back={{ href: `/b2b/packages/${packageId}`, label: p.title }} title="Custom booking" subtitle="Book this package on your own dates. Our team confirms availability and the price." steps={STEPS} current={0} />
      <FlowLayout
        aside={
          <SummaryCard
            title={p.title}
            meta={[durationText(p.duration, p.durationType), p.facts?.destination].filter(Boolean).join(" · ")}
            footer={<><Btn className="w-full py-2.5" onClick={next}>Continue to client details</Btn><p className="text-center text-xs text-neutral-500">Step 1 of 2 · nothing is submitted yet</p></>}
          >
            <SummaryRows>
              <SummaryRow icon={CalendarDays} label="Start" value={d.startDate && !dateError ? formatDate(d.startDate) : <span className="font-normal text-neutral-400">Not set</span>} />
              <SummaryRow icon={CalendarDays} label="End" value={d.startDate && !dateError ? formatDate(endDate) : <span className="font-normal text-neutral-400">—</span>} />
              <SummaryRow icon={Users} label="Clients" value={paxValid ? d.pax : "—"} />
            </SummaryRows>
            <PriceNote />
          </SummaryCard>
        }
      >
        <FlowSection step={1} title="Travel dates" description="The end date follows from the package length.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Start date" type="date" required min={todayIso()} value={d.startDate} error={tried ? dateError : undefined} onChange={(e) => set({ startDate: e.target.value })} />
            <Input label="End date" type="date" value={endDate} readOnly disabled hint={`${durationText(p.duration, p.durationType)} trip`} />
          </div>
        </FlowSection>

        <FlowSection step={2} title="Group size" description="You'll enter each client's details on the next step.">
          <div className="max-w-xs">
            <label htmlFor="custom-pax" className="mb-1.5 block text-sm font-medium text-neutral-700">Number of clients <span className="text-red-500">*</span></label>
            <PaxStepper id="custom-pax" value={d.pax} text={paxText ?? String(d.pax)} onText={setPaxText} onChange={(n) => set({ pax: n })} max={MAX_PAX} />
          </div>
        </FlowSection>

        <FlowSection step={3} title="Special requirements" description="Optional — anything our team should know when planning.">
          <Textarea rows={4} placeholder="Hotel category, room sharing, dietary needs, pickup point, extra nights…" value={d.specialRequirement} onChange={(e) => set({ specialRequirement: e.target.value })} />
        </FlowSection>
      </FlowLayout>
    </>
  );
}

/** Step 2: one form per client, then submit the custom request linked to the chosen package and dates. */
export function CustomBookingClients() {
  const router = useRouter();
  const draftJson = useDraftJson();
  const draft = useMemo(() => parseDraft(draftJson ?? null), [draftJson]);
  const loading = draftJson === undefined;
  const [travellers, setTravellers] = useState<TravellerInput[]>([]);
  const [tried, setTried] = useState(false);
  const submit = useAction((body: Record<string, unknown>) => portal.send<AnyB2BBooking>("POST", "bookings/on-request", body));
  const canDocuments = useCan("create:portal_traveller"); // same permission the upload endpoint requires
  const [uploading, setUploading] = useState(false);
  const busy = submit.pending || uploading;
  const pax = draft?.pax ?? 0;
  const rows = useMemo(() => resizeTravellers(travellers, pax), [travellers, pax]);
  const errors = useMemo(() => travellerErrors(rows, RULES), [rows]);

  if (loading) return <PageSkeleton />;
  if (!draft) return <Empty>Your custom booking draft has expired. Start again from a package and choose <span className="font-medium">Request custom dates</span>.</Empty>;

  const completeCount = errors.filter((e) => Object.keys(e).length === 0).length;
  const problem = tried ? validateTravellers(rows, RULES) : null;
  const editHref = `/b2b/custom-booking?packageId=${draft.packageId}`;

  const send = async () => {
    setTried(true);
    if (validateTravellers(rows, RULES)) {
      document.querySelector("[aria-invalid='true']")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const r = await submit.run({
      kind: "CUSTOM", packageId: draft.packageId, startDate: draft.startDate,
      ...(draft.specialRequirement.trim() ? { specialRequirement: draft.specialRequirement.trim() } : {}),
      travellers: cleanTravellers(rows),
    });
    if (!r) return;
    // A failed upload shows as a missing passport on the request page, where it can be added again.
    setUploading(true);
    await uploadDraftDocuments(r.id, rows, r.travellers);
    sessionStorage.removeItem(KEY);
    router.push(`/b2b/bookings/${r.id}`);
  };

  return (
    <>
      <FlowHeader back={{ href: editHref, label: "Trip details" }} title="Client details" subtitle={`Enter details for all ${plural(draft.pax, "client")}. The lead client is the main contact.`} steps={STEPS} current={1} />
      {submit.error && <div className="mb-6"><Alert variant="error" onClose={submit.clearError}>{submit.error}</Alert></div>}
      <FlowLayout
        aside={
          <SummaryCard
            title={draft.packageTitle}
            meta={[durationText(draft.duration, draft.durationType), draft.destination].filter(Boolean).join(" · ") || null}
            footer={
              <>
                {problem && <p role="alert" className="flex items-start gap-2 text-xs text-red-700"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{problem}</p>}
                <Btn className="w-full py-2.5" onClick={send} loading={busy} disabled={!canDocuments}>Submit custom request</Btn>
                <p className="text-center text-xs text-neutral-500">Nothing is charged until our team approves the request.</p>
              </>
            }
          >
            <SummaryRows>
              <SummaryRow icon={CalendarDays} label="Travel dates" value={<>{formatDate(draft.startDate)}{draft.endDate && draft.endDate !== draft.startDate && <span className="block text-xs font-normal text-neutral-500">to {formatDate(draft.endDate)}</span>}</>} />
              <SummaryRow icon={Users} label="Clients" value={draft.pax} />
              {draft.destination && <SummaryRow icon={MapPin} label="Destination" value={draft.destination} />}
              <SummaryRow icon={Clock} label="Price" value="After review" tone="muted" />
            </SummaryRows>
            {draft.specialRequirement.trim() && (
              <div className="rounded-xl bg-neutral-50 p-3 text-xs ring-1 ring-inset ring-(--b2b-hairline)">
                <p className="font-medium text-neutral-700">Special requirements</p>
                <p className="mt-1 whitespace-pre-line text-neutral-600">{draft.specialRequirement}</p>
              </div>
            )}
            <Link href={editHref} className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-900 hover:underline"><Pencil className="size-3.5" aria-hidden="true" />Edit trip details</Link>
            <PriceNote />
          </SummaryCard>
        }
      >
        <FlowSection
          title="Clients"
          description="Name, email, gender, nationality, country code, mobile, passport / ID number and a passport document are required."
          action={<span className={cn("rounded-full px-2.5 py-1 text-xs font-medium tabular-nums", completeCount === draft.pax ? "bg-green-100 text-green-800" : "bg-neutral-100 text-neutral-600")}>{completeCount} / {draft.pax} complete</span>}
        >
          {!canDocuments && <div className="mb-4"><Alert variant="warning" title="You can't submit this booking">Every traveller&apos;s passport must be uploaded, and your role can&apos;t upload documents. Ask your agency admin for traveller access.</Alert></div>}
          <TravellerFields travellers={rows} onChange={setTravellers} disabled={busy} errors={tried ? errors : undefined} requireGender withDocuments />
        </FlowSection>
      </FlowLayout>
    </>
  );
}

function Empty({ children, error }: { children: React.ReactNode; error?: boolean }) {
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <Alert variant={error ? "error" : "warning"}>{children}</Alert>
      <Link href="/b2b/packages" className="mt-4 inline-block text-sm font-medium text-neutral-800 hover:underline">Browse packages</Link>
    </div>
  );
}

function PageSkeleton() {
  const bar = "animate-pulse rounded-2xl bg-neutral-100";
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-6">
      <div className="h-16 w-1/2 animate-pulse rounded bg-neutral-100" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6"><div className={cn(bar, "h-40")} /><div className={cn(bar, "h-32")} /></div>
        <div className={cn(bar, "h-80")} />
      </div>
    </div>
  );
}
