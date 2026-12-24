"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft, BedDouble, Bus, CalendarDays, Check, ChevronDown, Clock, Gauge, Hotel, MapPin, Mountain, Sparkles, Star, Users, Utensils, X, type LucideIcon,
} from "lucide-react";
import { htmlToText } from "@/lib/html";
import { cn } from "@/lib/utils";
import { portal, useQuery } from "../lib/api";
import { formatBookBy, formatDate, formatLabelledMoney, isPriceMissing } from "../lib/format";
import { Alert, Badge } from "./ui";
import { QuotePanel } from "./QuotePanel";
import type { CatalogDeparture, CatalogItineraryDay, CatalogPackageDetail } from "../types";

/** CMS rich text → list items: `<li>`s when present, otherwise paragraphs / line breaks. */
function toItems(html: string | null): string[] {
  if (!html) return [];
  const lis = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => htmlToText(m[1]));
  const items = lis.length ? lis : html.split(/<\/p>|<br\s*\/?>|\n/i).map(htmlToText);
  return items.map((s) => s.replace(/^[-•*]\s*/, "")).filter(Boolean);
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const durationLabel = (p: CatalogPackageDetail) => {
  const n = Number(p.duration);
  const unit = p.durationType.toLowerCase().replace(/s$/, "");
  return plural(n, unit);
};

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "itinerary", label: "Itinerary" },
  { id: "inclusions", label: "What's included" },
  { id: "departures", label: "Departures" },
] as const;

export function PackageDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: p, error, loading } = useQuery<CatalogPackageDetail>(`catalog-detail:${id}`, () => portal.get(`packages/${id}`));
  const [departureId, setDepartureId] = useState("");

  // Default to the first bookable departure once loaded.
  const firstDeparture = p ? (p.departures.find((d) => d.bookable) ?? p.departures[0])?.id ?? "" : "";
  const activeDeparture = departureId || firstDeparture;

  // "Book now" from the list links to #book; the panel only exists once the package has loaded, so scroll then.
  const loaded = !!p;
  useEffect(() => {
    if (loaded && window.location.hash === "#book") document.getElementById("book")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [loaded]);

  if (loading) return <DetailSkeleton />;
  if (error || !p) {
    return (
      <div className="mx-auto max-w-lg space-y-4 py-16 text-center">
        <Alert variant="error">{error ?? "This package isn't available."}</Alert>
        <Link href="/b2b/packages" className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-700 hover:text-neutral-900"><ArrowLeft className="size-4" />Back to packages</Link>
      </div>
    );
  }

  const highlights = toItems(p.highlights);
  const includes = toItems(p.costIncludesText);
  const excludes = toItems(p.costExcludesText);
  const abstract = htmlToText(p.abstract);
  const hasDetails = !!htmlToText(p.details);
  const visibleSections = SECTIONS.filter((s) =>
    s.id === "overview" ? !!(abstract || highlights.length || hasDetails)
      : s.id === "itinerary" ? p.itinerary.length > 0
      : s.id === "inclusions" ? includes.length + excludes.length > 0
      : true);

  const pickDeparture = (dId: string) => {
    setDepartureId(dId);
    if (window.matchMedia("(max-width: 1023px)").matches) document.getElementById("book")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="pb-12">
      <Hero p={p} abstract={abstract} />

      {visibleSections.length > 1 && (
        <nav aria-label="Sections" className="sticky top-0 z-10 mb-6 border-b border-(--b2b-hairline) bg-white/90 backdrop-blur">
          <ul className="flex gap-6 overflow-x-auto text-sm">
            {visibleSections.map((s) => (
              <li key={s.id}><a href={`#${s.id}`} className="block whitespace-nowrap border-b-2 border-transparent py-3 font-medium text-neutral-500 transition-colors hover:border-neutral-300 hover:text-neutral-900">{s.label}</a></li>
            ))}
          </ul>
        </nav>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="min-w-0 space-y-6">
          {visibleSections.some((s) => s.id === "overview") && (
            <Section id="overview" title="Overview">
              {highlights.length > 0 && (
                <div className="mb-5 rounded-xl bg-amber-50/60 p-4 ring-1 ring-inset ring-amber-100">
                  <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-neutral-900"><Sparkles className="size-4 text-amber-600" aria-hidden="true" />Highlights</h3>
                  <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                    {highlights.map((h, i) => <li key={i} className="flex items-start gap-2 text-sm text-neutral-700"><Check className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />{h}</li>)}
                  </ul>
                </div>
              )}
              {hasDetails && <Expandable html={p.details ?? ""} />}
              <TripFacts p={p} />
            </Section>
          )}

          {p.itinerary.length > 0 && (
            <Section id="itinerary" title="Itinerary" subtitle={plural(p.itinerary.length, "day")}>
              <Itinerary days={p.itinerary} />
            </Section>
          )}

          {includes.length + excludes.length > 0 && (
            <Section id="inclusions" title="What's included">
              <div className="grid gap-6 md:grid-cols-2">
                {includes.length > 0 && <CheckList title="Included" items={includes} icon={Check} tone="text-green-600" />}
                {excludes.length > 0 && <CheckList title="Not included" items={excludes} icon={X} tone="text-neutral-400" />}
              </div>
            </Section>
          )}

          <Section id="departures" title="Departures" subtitle={p.departures.length ? `${plural(p.departures.length, "upcoming date")} · select one to price it` : undefined}>
            <DepartureList departures={p.departures} selected={activeDeparture} onSelect={pickDeparture} />
          </Section>
        </div>

        <aside id="book" aria-label="Book this package" className="scroll-mt-6 lg:sticky lg:top-16">
          <QuotePanel pkg={p} departureId={activeDeparture} onDepartureChange={setDepartureId} />
        </aside>
      </div>
    </div>
  );
}

// ── header ────────────────────────────────────────────────────────────────

function Hero({ p, abstract }: { p: CatalogPackageDetail; abstract: string }) {
  const next = p.departures.find((d) => d.bookable);
  const stats: { icon: LucideIcon; label: string; value: string }[] = [
    { icon: Clock, label: "Duration", value: durationLabel(p) },
    ...(p.groupSize ? [{ icon: Users, label: "Group size", value: p.groupSize }] : []),
    ...(p.maxAltitude ? [{ icon: Mountain, label: "Max altitude", value: p.maxAltitude }] : []),
    { icon: CalendarDays, label: "Next departure", value: next ? formatDate(next.departureDate) : "On request" },
  ];
  return (
    <header className="mb-6">
      <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-sm text-neutral-500">
        <Link href="/b2b/packages" className="inline-flex items-center gap-1 hover:text-neutral-800"><ArrowLeft className="size-4" aria-hidden="true" />Packages</Link>
        <span className="text-neutral-300">/</span>
        <span className="truncate text-neutral-700">{p.title}</span>
      </nav>

      <div className="rounded-2xl border border-(--b2b-hairline) bg-white p-6 shadow-(--b2b-shadow)">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {p.facts.destination && <span className="inline-flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-neutral-500"><MapPin className="size-3.5" aria-hidden="true" />{p.facts.destination}</span>}
          {p.isFeatured && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"><Star className="size-3 fill-current" aria-hidden="true" />Featured</span>}
          {p.facts.style && <Badge label={p.facts.style} color="blue" />}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">{p.title}</h1>
        {abstract && <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-neutral-600">{abstract}</p>}

        <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-(--b2b-hairline) ring-1 ring-(--b2b-hairline) sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="bg-white px-4 py-3">
              <dt className="flex items-center gap-1.5 text-xs text-neutral-500"><s.icon className="size-3.5" aria-hidden="true" />{s.label}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-neutral-900">{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </header>
  );
}

// ── sections ──────────────────────────────────────────────────────────────

function Section({ id, title, subtitle, children }: { id: string; title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-16 rounded-2xl border border-(--b2b-hairline) bg-white p-6 shadow-(--b2b-shadow)">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`${id}-h`} className="text-lg font-semibold text-neutral-900">{title}</h2>
        {subtitle && <p className="text-xs text-neutral-500">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

/** Admin-authored package description (trusted CMS HTML, same as the public site), clamped with a "Read more". */
function Expandable({ html }: { html: string }) {
  const [open, setOpen] = useState(false);
  const long = htmlToText(html).length > 600;
  return (
    <div>
      <div className={cn("relative", long && !open && "max-h-56 overflow-hidden")}>
        <div
          className="space-y-3 text-sm leading-relaxed text-neutral-700 [&_a]:text-(--b2b-accent) [&_a]:underline [&_h2]:mt-4 [&_h2]:font-semibold [&_h2]:text-neutral-900 [&_h3]:mt-3 [&_h3]:font-semibold [&_h3]:text-neutral-900 [&_li]:ml-5 [&_ol]:list-decimal [&_strong]:font-semibold [&_strong]:text-neutral-900 [&_ul]:list-disc"
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {long && !open && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-white" />}
      </div>
      {long && (
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-neutral-900 hover:underline">
          {open ? "Show less" : "Read more"}<ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function TripFacts({ p }: { p: CatalogPackageDetail }) {
  const facts: { icon: LucideIcon; label: string; value: string | null }[] = [
    { icon: Gauge, label: "Difficulty", value: p.facts.grade },
    { icon: Hotel, label: "Accommodation", value: p.facts.accommodation },
    { icon: Utensils, label: "Meals", value: p.facts.meals },
    { icon: Bus, label: "Transport", value: p.facts.transportation },
  ];
  const shown = facts.filter((f) => f.value);
  if (!shown.length) return null;
  return (
    <dl className="mt-5 grid gap-3 border-t border-(--b2b-hairline) pt-5 sm:grid-cols-2">
      {shown.map((f) => (
        <div key={f.label} className="flex items-start gap-3">
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-600"><f.icon className="size-4" /></span>
          <div><dt className="text-xs text-neutral-500">{f.label}</dt><dd className="text-sm font-medium text-neutral-900">{f.value}</dd></div>
        </div>
      ))}
    </dl>
  );
}

function Itinerary({ days }: { days: CatalogItineraryDay[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? days : days.slice(0, 6);
  return (
    <>
      <ol className="relative">
        {shown.map((d, i) => (
          <li key={d.id} className="relative flex gap-4 pb-5 last:pb-0">
            {i < shown.length - 1 && <span aria-hidden="true" className="absolute left-[17px] top-9 bottom-0 w-px bg-(--b2b-hairline)" />}
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-xs font-semibold text-white">{d.day.replace(/^day\s*/i, "") || i + 1}</span>
            <div className="min-w-0 pt-1.5">
              <p className="text-sm font-semibold text-neutral-900">{d.title || d.day}</p>
              {d.summary && <p className="mt-0.5 text-sm text-neutral-600">{htmlToText(d.summary)}</p>}
              {(d.accommodation || d.meals || d.elevation) && (
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500">
                  {d.elevation && <span className="inline-flex items-center gap-1"><Mountain className="size-3.5" aria-hidden="true" />{d.elevation}</span>}
                  {d.accommodation && <span className="inline-flex items-center gap-1"><BedDouble className="size-3.5" aria-hidden="true" />{d.accommodation}</span>}
                  {d.meals && <span className="inline-flex items-center gap-1"><Utensils className="size-3.5" aria-hidden="true" />{d.meals}</span>}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
      {days.length > 6 && (
        <button type="button" onClick={() => setAll((a) => !a)} className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-neutral-900 hover:underline">
          {all ? "Show fewer days" : `Show all ${days.length} days`}<ChevronDown className={cn("size-4 transition-transform", all && "rotate-180")} aria-hidden="true" />
        </button>
      )}
    </>
  );
}

function CheckList({ title, items, icon: Icon, tone }: { title: string; items: string[]; icon: LucideIcon; tone: string }) {
  return (
    <div>
      <h3 className="mb-2.5 text-sm font-semibold text-neutral-900">{title}</h3>
      <ul className="space-y-2">
        {items.map((t, i) => <li key={i} className="flex items-start gap-2 text-sm text-neutral-700"><Icon className={cn("mt-0.5 size-4 shrink-0", tone)} aria-hidden="true" />{t}</li>)}
      </ul>
    </div>
  );
}

function DepartureList({ departures, selected, onSelect }: { departures: CatalogDeparture[]; selected: string; onSelect: (id: string) => void }) {
  if (departures.length === 0) return <p className="rounded-xl border border-dashed border-neutral-300 px-4 py-8 text-center text-sm text-neutral-500">No upcoming departures are scheduled. Use <span className="font-medium text-neutral-700">Request custom dates</span> to book your own.</p>;
  return (
    <ul role="radiogroup" aria-label="Departure" className="divide-y divide-(--b2b-hairline) overflow-hidden rounded-xl border border-(--b2b-hairline)">
      {departures.map((d) => {
        const on = d.id === selected;
        const seats = d.availability.available;
        const date = new Date(d.departureDate);
        return (
          <li key={d.id}>
            <button
              type="button" role="radio" aria-checked={on} onClick={() => onSelect(d.id)}
              className={cn("flex w-full items-center gap-4 px-4 py-3 text-left transition-colors", on ? "bg-red-50/60" : "hover:bg-neutral-50", !d.bookable && "opacity-60")}
            >
              <span className={cn("flex w-12 shrink-0 flex-col items-center rounded-lg py-1 ring-1 ring-inset", on ? "bg-white ring-(--b2b-accent)" : "bg-neutral-50 ring-(--b2b-hairline)")}>
                <span className="text-[10px] font-semibold uppercase text-neutral-500">{date.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}</span>
                <span className="text-lg font-semibold leading-tight text-neutral-900">{date.getUTCDate()}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-neutral-900">{formatDate(d.departureDate)}</span>
                <span className="mt-0.5 block text-xs text-neutral-500">
                  {d.bookable ? (d.cutoffAt ? `Book by ${formatBookBy(d.cutoffAt)}` : "Open for booking") : "Not bookable"}
                  {" · "}
                  <span className={cn(seats !== null && seats <= 5 && d.bookable && "font-medium text-amber-700")}>{seats === null ? "seats on request" : `${plural(seats, "seat")} left`}</span>
                  {d.availability.source === "ALLOTMENT" && <span className="text-purple-700"> · your allotment</span>}
                </span>
              </span>
              <span className="shrink-0 text-right">
                {isPriceMissing(d.rate)
                  ? <span className="text-sm text-neutral-500">On request</span>
                  : <><span className="block text-sm font-semibold tabular-nums text-neutral-900">{formatLabelledMoney(d.rate.unitPrice, d.rate.currency)}</span><span className="block text-[11px] text-neutral-500">net / person</span></>}
              </span>
              <span aria-hidden="true" className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border-2", on ? "border-(--b2b-accent) bg-(--b2b-accent)" : "border-neutral-300")}>
                {on && <span className="size-1.5 rounded-full bg-white" />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ── loading ───────────────────────────────────────────────────────────────

function DetailSkeleton() {
  const bar = "animate-pulse rounded bg-neutral-200/70";
  return (
    <div aria-busy="true" aria-label="Loading package" className="space-y-6">
      <div className={cn(bar, "h-4 w-40")} />
      <div className="space-y-3 rounded-2xl border border-(--b2b-hairline) bg-white p-6">
        <div className={cn(bar, "h-8 w-2/3")} /><div className={cn(bar, "h-4 w-full max-w-2xl")} /><div className={cn(bar, "h-4 w-1/2")} />
        <div className="grid grid-cols-2 gap-3 pt-3 sm:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className={cn(bar, "h-12")} />)}</div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">{[0, 1].map((i) => <div key={i} className={cn(bar, "h-56 rounded-2xl")} />)}</div>
        <div className={cn(bar, "h-96 rounded-2xl")} />
      </div>
    </div>
  );
}
