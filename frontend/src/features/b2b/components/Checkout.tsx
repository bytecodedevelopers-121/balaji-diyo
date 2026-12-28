"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, Clock, Info, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { portal, useAction, useQuery } from "../lib/api";
import { formatBookBy, formatDate, formatLabelledMoney, priceSourceLabel } from "../lib/format";
import { BookingStatusBadge } from "./badges";
import { Alert, Btn, Textarea } from "./ui";
import { FlowDone, FlowHeader, Stepper, FlowLayout, FlowSection, SummaryCard, SummaryRow, SummaryRows, tripEndDate } from "./BookingFlow";
import { TravellerFields, cleanTravellers, resizeTravellers, travellerErrors, validateTravellers } from "./TravellerFields";
import { uploadDraftDocuments } from "./TravellerDocuments";
import { useCan } from "./session";
import type { AnyB2BBooking, CatalogPackageDetail, Quote, TravellerInput } from "../types";

const RULES = { requireDocuments: true };
const STEPS = ["Departure", "Travellers", "Submitted"];

/** Checkout for a departure (?departureId=&packageId=&pax=). Every booking is a request that staff approve; the server prices it on submit. */
export function Checkout() {
  const params = useSearchParams();
  const router = useRouter();
  const departureId = params.get("departureId") ?? "";
  const packageId = params.get("packageId") ?? "";
  const pax = Number(params.get("pax") ?? "0");
  const ready = !!departureId && !!packageId && Number.isInteger(pax) && pax >= 1;

  const quoteA = useAction((body: Record<string, unknown>) => portal.send<Quote>("POST", "pricing/quote", body));
  const pkgQ = useQuery<CatalogPackageDetail>(ready ? `catalog-detail:${packageId}` : null, () => portal.get(`packages/${packageId}`));
  const requestA = useAction((body: Record<string, unknown>) => portal.send<AnyB2BBooking>("POST", "bookings/on-request", body));

  const [quote, setQuote] = useState<Quote | null>(null);
  const [travellers, setTravellers] = useState<TravellerInput[]>([]);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [result, setResult] = useState<AnyB2BBooking | null>(null);

  const canDocuments = useCan("create:portal_traveller"); // same permission the upload endpoint requires
  const [uploading, setUploading] = useState(false);
  const [failedDocs, setFailedDocs] = useState<string[]>([]);

  const runQuote = quoteA.run;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    runQuote({ packageId, departureId, paxCount: pax }).then((q) => { if (live && q) setQuote(q); });
    return () => { live = false; };
  }, [ready, packageId, departureId, pax, runQuote]);

  const rows = useMemo(() => resizeTravellers(travellers, Math.max(pax, 0)), [travellers, pax]);
  const errors = useMemo(() => travellerErrors(rows, RULES), [rows]);
  const completeCount = errors.filter((e) => Object.keys(e).length === 0).length;

  if (!ready) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <Alert variant="warning">Nothing to check out yet. Choose a package and departure first.</Alert>
        <Link href="/b2b/packages" className="mt-4 inline-block text-sm font-medium text-neutral-800 hover:underline">Browse packages</Link>
      </div>
    );
  }

  const pkg = pkgQ.data;
  const cur = quote?.currency ?? "USD";

  const blockers = quote?.reasons ?? [];
  const seatShortage = blockers.length > 0 && blockers.every((b) => b.code === "INSUFFICIENT_SEATS");
  // A full departure can still be requested: the team may be able to make room.
  const canSubmit = !!quote && canDocuments && (blockers.length === 0 || seatShortage);
  const shownBlockers = blockers.filter((b) => !(seatShortage && b.code === "INSUFFICIENT_SEATS"));
  const busy = requestA.pending || uploading;
  const serverError = requestA.error ?? quoteA.error;
  const travellerProblem = tried ? validateTravellers(rows, RULES) : null;
  const backHref = `/b2b/packages/${packageId}`;

  const submit = async () => {
    setTried(true);
    if (validateTravellers(rows, RULES)) {
      document.querySelector("[aria-invalid='true']")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const base = { travellers: cleanTravellers(rows) };
    const r = await requestA.run({ kind: "DEPARTURE", departureId, paxCount: pax, ...(note.trim() ? { specialRequirement: note.trim() } : {}), ...base });
    if (!r) return;
    if (r.kind === "BOOKING" && rows.length > 0) {
      setUploading(true);
      setFailedDocs(await uploadDraftDocuments(r.id, rows, r.travellers));
      setUploading(false);
    }
    setResult(r); document.getElementById("portal-main")?.scrollTo({ top: 0 });
  };

  if (result) {
    const isBooking = result.kind === "BOOKING";
    const confirmed = result.b2bStatus === "CONFIRMED";
    return (
      <>
        <div className="flex justify-center pt-2"><Stepper steps={STEPS} current={2} /></div>
        {failedDocs.length > 0 && (
          <div className="mx-auto mt-6 max-w-xl"><Alert variant="warning" title="Some documents were not uploaded">
            Your request went through, but it can&apos;t be approved until every passport is uploaded. Add these again from the booking page:
            <ul className="mt-1 list-disc pl-5">{failedDocs.map((f, i) => <li key={i}>{f}</li>)}</ul>
          </Alert></div>
        )}
        <FlowDone
          tone={confirmed ? "success" : "pending"}
          title={confirmed ? "Booking confirmed" : "Request submitted"}
          reference={isBooking ? result.reference : undefined}
          badge={<BookingStatusBadge status={result.b2bStatus} />}
          actions={<><Btn onClick={() => router.push(`/b2b/bookings/${result.id}`)}>View booking</Btn><Btn variant="outline" onClick={() => router.push("/b2b/packages")}>Book another package</Btn></>}
        >
          {result.b2bStatus === "PENDING_APPROVAL"
            ? "Our operations team will review this request. Nothing is due and no seats are held until it's approved. You can follow its status under Bookings."
            : <>{isBooking && Number(result.outstanding) > 0 && <>{formatLabelledMoney(result.outstanding, cur)} is due. Pay it by bank transfer from the <Link href="/b2b/payments" className="font-medium text-neutral-900 underline">Payments</Link> page. </>}You can add the remaining traveller details from the booking page any time before departure.</>}
        </FlowDone>
      </>
    );
  }

  return (
    <>
      <FlowHeader
        back={{ href: backHref, label: pkg?.title ?? quote?.packageTitle ?? "Back to package" }}
        title="Checkout"
        subtitle="Add your travellers, then send the booking to our team for approval."
        steps={STEPS}
        current={1}
      />

      {serverError && <div className="mb-6"><Alert variant="error" onClose={() => { requestA.clearError(); quoteA.clearError(); }}>{serverError}</Alert></div>}

      <FlowLayout
        aside={
          <SummaryCard
            title={quote?.packageTitle ?? pkg?.title ?? "Loading…"}
            meta={pkg && quote ? <>{Number(pkg.duration)} {pkg.durationType.toLowerCase()}{pkg.facts.destination ? ` · ${pkg.facts.destination}` : ""}</> : null}
            footer={
              <>
                {travellerProblem && <p role="alert" className="flex items-start gap-2 text-xs text-red-700"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{travellerProblem}</p>}
                <Btn className="w-full py-2.5" onClick={submit} loading={busy} disabled={!canSubmit}>
                  Submit request
                </Btn>
                <p className="text-center text-xs text-neutral-500">
                  Our team reviews every booking. Seats are reserved and payment is due once it&apos;s approved.
                </p>
              </>
            }
          >
            {!quote ? (
              quoteA.pending ? <SummarySkeleton /> : <p className="text-sm text-neutral-500">We couldn&apos;t price this departure. Go back and pick another date.</p>
            ) : (
              <>
                <SummaryRows>
                  <SummaryRow icon={CalendarDays} label="Travel dates" value={<>{formatDate(quote.travelDate)}{pkg && /day/i.test(pkg.durationType) && Number(pkg.duration) > 1 ? <span className="block text-xs font-normal text-neutral-500">to {formatDate(tripEndDate(quote.travelDate, pkg.duration, pkg.durationType))}</span> : null}</>} />
                  <SummaryRow icon={Users} label="Travellers" value={quote.paxCount} />
                  {quote.cutoffAt && <SummaryRow icon={Clock} label="Book by" value={formatBookBy(quote.cutoffAt)} />}
                </SummaryRows>
                <SummaryRows>
                  <SummaryRow label={`${formatLabelledMoney(quote.unitPrice, cur)} × ${quote.paxCount}`} value={formatLabelledMoney(quote.netPayable, cur)} />
                  <SummaryRow strong label="Total (net)" value={formatLabelledMoney(quote.netPayable, cur)} />
                </SummaryRows>
                <p className="-mt-2 text-xs text-neutral-500">{priceSourceLabel(quote)} · payable in {cur}</p>
                {(shownBlockers.length > 0 || quote.warnings.length > 0) && (
                  <ul className="space-y-1.5">
                    {shownBlockers.map((b) => <li key={b.code} className="flex items-start gap-2 text-xs text-red-700"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{b.message}</li>)}
                    {quote.warnings.map((w) => <li key={w.code} className="flex items-start gap-2 text-xs text-amber-800"><Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{w.message}</li>)}
                  </ul>
                )}
              </>
            )}
          </SummaryCard>
        }
      >
        <FlowSection
          step={1}
          title="Traveller details"
          description={`Enter details for all ${pax} ${pax === 1 ? "traveller" : "travellers"}. The lead traveller is the main contact for this booking. A passport document is required for each traveller.`}
          action={<span className={cn("rounded-full px-2.5 py-1 text-xs font-medium tabular-nums", completeCount === pax ? "bg-green-100 text-green-800" : "bg-neutral-100 text-neutral-600")}>{completeCount} / {pax} complete</span>}
        >
          {!canDocuments && <div className="mb-4"><Alert variant="warning" title="You can't submit this booking">Every traveller&apos;s passport must be uploaded, and your role can&apos;t upload documents. Ask your agency admin for traveller access.</Alert></div>}
          <TravellerFields travellers={rows} onChange={setTravellers} disabled={busy} errors={tried ? errors : undefined} withDocuments />
        </FlowSection>

        <FlowSection step={2} title="Special requests">
          {seatShortage && <div className="mb-4"><Alert variant="warning" title="Not enough seats left on this departure">You can still send this booking. Our team will try to make room.</Alert></div>}
          <Textarea label="Anything we should know? (optional)" placeholder="Room sharing, dietary needs, pickup point…" value={note} maxLength={2000} disabled={busy} onChange={(e) => setNote(e.target.value)} />
        </FlowSection>

        <FlowSection step={3} title="Payment" description="Pay by bank transfer after approval, in full or in installments.">
          <p className="text-sm text-neutral-600">
            {quote ? <>Once approved, <span className="font-medium tabular-nums text-neutral-900">{formatLabelledMoney(quote.netPayable, cur)}</span> is added to your amount due.</> : "Once approved, the price is added to your amount due."}
            {" "}Upload each transfer receipt from the booking or the Payments page and our finance team verifies it.
          </p>
        </FlowSection>
      </FlowLayout>
    </>
  );
}

function SummarySkeleton() {
  return <div aria-busy="true" className="space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-4 animate-pulse rounded bg-neutral-100" />)}</div>;
}
