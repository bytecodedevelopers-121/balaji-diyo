"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Check, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

/** Shared pieces of the booking screens (package → checkout, custom booking steps): page head, steps, sticky summary, pax stepper. */

export function FlowHeader({ back, title, subtitle, steps, current }: { back: { href: string; label: string }; title: string; subtitle?: ReactNode; steps?: string[]; current?: number }) {
  return (
    <header className="mb-6 space-y-4">
      <Link href={back.href} className="inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-800"><ArrowLeft className="size-4" aria-hidden="true" />{back.label}</Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>}
        </div>
        {steps && current !== undefined && <Stepper steps={steps} current={current} />}
      </div>
    </header>
  );
}

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol aria-label="Progress" className="flex items-center gap-2 text-sm">
      {steps.map((s, i) => {
        const state = i < current ? "done" : i === current ? "current" : "todo";
        return (
          <li key={s} className="flex items-center gap-2" aria-current={state === "current" ? "step" : undefined}>
            {i > 0 && <span aria-hidden="true" className={cn("h-px w-6 sm:w-10", i <= current ? "bg-neutral-900" : "bg-neutral-300")} />}
            <span className={cn("flex size-6 items-center justify-center rounded-full text-xs font-semibold", state === "todo" ? "bg-neutral-100 text-neutral-500 ring-1 ring-inset ring-neutral-200" : "bg-neutral-900 text-white")}>
              {state === "done" ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
            </span>
            <span className={cn("hidden font-medium sm:inline", state === "todo" ? "text-neutral-500" : "text-neutral-900")}>{s}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Two-column booking page: form on the left, sticky summary on the right (stacked on mobile, summary first). */
export function FlowLayout({ children, aside }: { children: ReactNode; aside: ReactNode }) {
  return (
    <div className="grid gap-6 pb-12 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <aside className="lg:sticky lg:top-6 lg:order-2">{aside}</aside>
      <div className="min-w-0 space-y-6 lg:order-1">{children}</div>
    </div>
  );
}

export function FlowSection({ title, description, step, action, children }: { title: string; description?: ReactNode; step?: number; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-(--b2b-hairline) bg-white shadow-(--b2b-shadow)">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-(--b2b-hairline) px-5 py-4">
        <div className="flex items-start gap-3">
          {step !== undefined && <span aria-hidden="true" className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-xs font-semibold text-white">{step}</span>}
          <div><h2 className="font-semibold text-neutral-900">{title}</h2>{description && <p className="mt-0.5 text-sm text-neutral-500">{description}</p>}</div>
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

/** Sticky order summary card: title block, rows, and a footer for the primary action. */
export function SummaryCard({ eyebrow = "Booking summary", title, meta, children, footer }: { eyebrow?: string; title: string; meta?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-(--b2b-hairline) bg-white shadow-(--b2b-shadow)">
      <div className="border-b border-(--b2b-hairline) bg-linear-to-b from-neutral-50 to-white px-5 py-4">
        <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{eyebrow}</p>
        <p className="mt-1 font-semibold leading-snug text-neutral-900">{title}</p>
        {meta && <div className="mt-1 text-xs text-neutral-500">{meta}</div>}
      </div>
      <div className="space-y-4 px-5 py-4">{children}</div>
      {footer && <div className="space-y-3 border-t border-(--b2b-hairline) bg-neutral-50/60 px-5 py-4">{footer}</div>}
    </div>
  );
}

export function SummaryRows({ children }: { children: ReactNode }) {
  return <dl className="space-y-2 text-sm">{children}</dl>;
}

export function SummaryRow({ label, value, strong, tone, icon: Icon }: { label: ReactNode; value: ReactNode; strong?: boolean; tone?: "muted" | "warn" | "good"; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", strong && "border-t border-(--b2b-hairline) pt-3")}>
      <dt className={cn("flex items-center gap-1.5", strong ? "font-medium text-neutral-900" : "text-neutral-600")}>{Icon && <Icon className="size-4 text-neutral-400" />}{label}</dt>
      <dd className={cn("text-right tabular-nums", strong ? "text-lg font-semibold text-neutral-900" : "font-medium text-neutral-900", tone === "muted" && "font-normal text-neutral-500", tone === "warn" && "text-amber-700", tone === "good" && "text-green-700")}>{value}</dd>
    </div>
  );
}

/** − [n] + control for a traveller count, clamped to 1…max. `onChange` gets a valid number; typing is allowed. */
export function PaxStepper({ id, value, text, onText, onChange, max = 500, disabled }: { id: string; value: number; text: string; onText: (t: string) => void; onChange: (n: number) => void; max?: number; disabled?: boolean }) {
  const valid = Number.isInteger(value) && value >= 1 && value <= max;
  const set = (n: number) => { const v = Math.max(1, Math.min(max, n)); onChange(v); onText(String(v)); };
  const btn = "flex w-11 shrink-0 items-center justify-center bg-white text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-neutral-900 disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div>
      <div className={cn("flex items-stretch overflow-hidden rounded-[10px] border focus-within:ring-2", valid ? "border-(--b2b-hairline) focus-within:border-(--b2b-accent) focus-within:ring-(--b2b-accent)/25" : "border-red-400 focus-within:ring-red-300")}>
        <button type="button" aria-label="Remove a traveller" className={btn} disabled={disabled || value <= 1} onClick={() => set(value - 1)}><Minus className="size-4" /></button>
        <input
          id={id} inputMode="numeric" value={text} disabled={disabled} aria-invalid={!valid || undefined}
          onChange={(e) => { const raw = e.target.value.replace(/\D/g, ""); onText(raw); onChange(raw === "" ? 0 : Number(raw)); }}
          onBlur={() => { if (!valid) set(value || 1); }}
          className="w-full min-w-0 border-x border-(--b2b-hairline) bg-white py-2 text-center text-sm font-medium tabular-nums text-neutral-900 outline-none"
        />
        <button type="button" aria-label="Add a traveller" className={btn} disabled={disabled || value >= max} onClick={() => set(value + 1)}><Plus className="size-4" /></button>
      </div>
      {!valid && <p role="alert" className="mt-1 text-xs text-red-600">Enter between 1 and {max} travellers.</p>}
    </div>
  );
}

/** Last day of the trip (YYYY-MM-DD), from the package duration. Same rule as the server, which sets the real end date. */
export const tripEndDate = (start: string, duration: string, durationType: string): string => {
  if (!start || !/day/i.test(durationType)) return start.slice(0, 10);
  const days = Math.max(Math.ceil(Number(duration) || 1), 1);
  const d = new Date(`${start.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days - 1);
  return d.toISOString().slice(0, 10);
};

/** Final screen after submitting: big status mark, headline, what happens next, and the way on. */
export function FlowDone({ tone, title, reference, badge, children, actions }: { tone: "success" | "pending"; title: string; reference?: string; badge?: ReactNode; children: ReactNode; actions: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl py-10 text-center">
      <span aria-hidden="true" className={cn("mx-auto flex size-14 items-center justify-center rounded-full", tone === "success" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700")}>
        <Check className="size-7" />
      </span>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight text-neutral-900">{title}</h1>
      {(reference || badge) && <div className="mt-2 flex items-center justify-center gap-2">{reference && <span className="font-mono text-sm font-semibold text-neutral-700">{reference}</span>}{badge}</div>}
      <div className="mt-4 text-sm leading-relaxed text-neutral-600">{children}</div>
      <div className="mt-6 flex flex-wrap justify-center gap-2">{actions}</div>
    </div>
  );
}
