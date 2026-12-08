"use client";

import { forwardRef, useEffect, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, Eye, EyeOff, Search, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// ── layout ────────────────────────────────────────────────────────────────
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-(--b2b-hairline) bg-white p-5 shadow-(--b2b-shadow)", className)}>{children}</div>;
}

export interface Crumb { label: string; href?: string }

export function PageHeader({ title, back, crumbs, action, subtitle }: { title: string; back?: { href: string; label: string }; crumbs?: Crumb[]; action?: ReactNode; subtitle?: string }) {
  return (
    <div className="mb-6">
      {(back || (crumbs && crumbs.length > 0)) && (
        <div className="mb-1.5 flex items-center gap-2 text-sm text-neutral-500">
          {back && <Link href={back.href} aria-label={`Back to ${back.label}`} className="inline-flex items-center text-neutral-400 hover:text-neutral-700"><ArrowLeft className="size-4" /></Link>}
          {crumbs && crumbs.length > 0 ? (
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5">
              {crumbs.map((c, i) => (
                <span key={i} className="flex items-center gap-1.5">
                  {c.href ? <Link href={c.href} className="hover:text-neutral-800">{c.label}</Link> : <span className="text-neutral-700">{c.label}</span>}
                  {i < crumbs.length - 1 && <span className="text-neutral-300">/</span>}
                </span>
              ))}
            </nav>
          ) : back && <Link href={back.href} className="hover:text-neutral-800">{back.label}</Link>}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">{title}</h1>
        {action && <div className="flex items-center gap-2">{action}</div>}
      </div>
      {subtitle && <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>}
    </div>
  );
}

const TONE = {
  blue: ["border-blue-100 bg-blue-50/50", "bg-blue-100/70 text-blue-700"],
  green: ["border-green-100 bg-green-50/50", "bg-green-100/70 text-green-700"],
  amber: ["border-amber-100 bg-amber-50/50", "bg-amber-100/70 text-amber-700"],
  red: ["border-red-100 bg-red-50/50", "bg-red-100/70 text-red-700"],
  slate: ["border-slate-200 bg-white", "bg-slate-100 text-slate-600"],
} as const;

/** Headline number with an optional icon and a small note underneath. */
export function StatCard({ label, value, icon: Icon, tone = "slate", note }: { label: string; value: ReactNode; icon?: LucideIcon; tone?: keyof typeof TONE; note?: ReactNode }) {
  return (
    <div className={cn("rounded-xl border p-4", TONE[tone][0])}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">{value}</p>
        </div>
        {Icon && <span aria-hidden="true" className={cn("shrink-0 rounded-lg p-2", TONE[tone][1])}><Icon className="size-5" /></span>}
      </div>
      {note && <p className="mt-1.5 text-xs text-neutral-500">{note}</p>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span role="status" aria-label="Loading" className={cn("inline-block size-5 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-700", className)} />;
}

export const Centered = ({ children }: { children: ReactNode }) => <div className="flex justify-center py-16">{children}</div>;

// ── feedback ──────────────────────────────────────────────────────────────
const ALERT = {
  info: "border-blue-200 bg-blue-50 text-blue-900",
  success: "border-green-200 bg-green-50 text-green-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  error: "border-red-200 bg-red-50 text-red-900",
} as const;

export function Alert({ variant = "info", title, children, onClose }: { variant?: keyof typeof ALERT; title?: string; children: ReactNode; onClose?: () => void }) {
  return (
    <div role={variant === "error" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-lg border px-4 py-3 text-sm", ALERT[variant])}>
      <div className="flex-1">{title && <p className="font-semibold">{title}</p>}<div>{children}</div></div>
      {onClose && <button type="button" aria-label="Dismiss" onClick={onClose} className="text-lg leading-none opacity-60 hover:opacity-100">×</button>}
    </div>
  );
}

const BADGE = {
  green: "bg-green-100 text-green-700", red: "bg-red-100 text-red-700", yellow: "bg-yellow-100 text-yellow-800", gray: "bg-neutral-100 text-neutral-700",
  blue: "bg-blue-100 text-blue-700", orange: "bg-orange-100 text-orange-700", purple: "bg-purple-100 text-purple-700", indigo: "bg-indigo-100 text-indigo-700",
} as const;
export type BadgeColor = keyof typeof BADGE;
export const Badge = ({ label, color = "gray" }: { label: string; color?: BadgeColor }) => (
  <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ring-black/5", BADGE[color])}>{label}</span>
);

// ── controls ──────────────────────────────────────────────────────────────
const VARIANT = {
  primary: "bg-(--b2b-accent) text-white shadow-(--b2b-shadow) hover:bg-(--b2b-accent-strong)",
  secondary: "bg-neutral-100 text-neutral-900 hover:bg-neutral-200",
  outline: "border border-(--b2b-hairline) bg-white text-neutral-800 shadow-(--b2b-shadow) hover:bg-neutral-50",
  danger: "bg-red-600 text-white hover:bg-red-700",
  ghost: "text-neutral-700 hover:bg-neutral-100",
} as const;

export function Btn({ variant = "primary", size = "md", loading, className, children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANT; size?: "sm" | "md"; loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={cn("inline-flex items-center justify-center gap-2 rounded-[10px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50", size === "sm" ? "px-3 py-1.5 text-sm" : "px-4 py-2 text-sm", VARIANT[variant], className)}
    >
      {loading && <Spinner className="size-4 border-white/40 border-t-white" />}
      {children}
    </button>
  );
}

interface FieldShell { label?: string; error?: string; hint?: string; required?: boolean }
const fieldClass = (error?: string) =>
  cn("w-full rounded-[10px] border bg-white px-3 py-2 text-sm text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 focus:ring-2 disabled:cursor-not-allowed disabled:bg-neutral-50", error ? "border-red-400 focus:ring-red-300" : "border-(--b2b-hairline) hover:border-neutral-300 focus:border-(--b2b-accent) focus:ring-(--b2b-accent)/25");

function Shell({ label, error, hint, required, id, children }: FieldShell & { id?: string; children: ReactNode }) {
  return (
    <div>
      {label && <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-neutral-700">{label}{required && <span className="ml-0.5 text-red-500">*</span>}</label>}
      {children}
      {error ? <p role="alert" className="mt-1 text-xs text-red-600">{error}</p> : hint ? <p className="mt-1 text-xs text-neutral-500">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldShell>(function Input({ label, error, hint, required, className, id, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  const [shown, setShown] = useState(false);
  const isPassword = rest.type === "password";
  return (
    <Shell label={label} error={error} hint={hint} required={required} id={fid}>
      {isPassword ? (
        <div className="relative">
          <input ref={ref} id={fid} aria-invalid={!!error || undefined} required={required} className={cn(fieldClass(error), "pr-10", className)} {...rest} type={shown ? "text" : "password"} />
          <button
            type="button"
            onClick={() => setShown((s) => !s)}
            aria-label={shown ? "Hide password" : "Show password"}
            aria-pressed={shown}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-neutral-400 hover:text-neutral-700 focus-visible:outline-2 focus-visible:outline-(--b2b-accent)"
          >
            {shown ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </button>
        </div>
      ) : (
        <input ref={ref} id={fid} aria-invalid={!!error || undefined} required={required} className={cn(fieldClass(error), className)} {...rest} />
      )}
    </Shell>
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & FieldShell & { options: { value: string; label: string }[]; placeholder?: string }>(function Select({ label, error, hint, required, options, placeholder, className, id, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Shell label={label} error={error} hint={hint} required={required} id={fid}>
      <select ref={ref} id={fid} className={cn(fieldClass(error), className)} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Shell>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & FieldShell>(function Textarea({ label, error, hint, required, className, id, rows = 3, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  return <Shell label={label} error={error} hint={hint} required={required} id={fid}><textarea ref={ref} id={fid} rows={rows} className={cn(fieldClass(error), className)} {...rest} /></Shell>;
});

// ── modal ─────────────────────────────────────────────────────────────────
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  // Inside the partner portal, show as a page in the content area (sidebar stays) instead of a popup.
  const slot = document.getElementById("portal-page-slot");
  if (slot) {
    return createPortal(
      <div role="region" aria-label={title} className="w-full max-w-[1600px] px-4 py-6 lg:px-8">
        <button type="button" onClick={onClose} className="mb-3 text-sm font-medium text-slate-500 hover:text-slate-900">← Back</button>
        <h1 className="mb-4 text-2xl font-semibold text-slate-900">{title}</h1>
        <div className={cn("rounded-xl border border-(--b2b-hairline) bg-white shadow-(--b2b-shadow)", wide ? "max-w-3xl" : "max-w-xl")}>
          <div className="px-5 py-5">{children}</div>
          {footer && <div className="border-t border-slate-200 px-5 py-3">{footer}</div>}
        </div>
      </div>,
      slot,
    );
  }
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="fixed inset-0 bg-black/50" onClick={onClose} aria-hidden="true" />
      <div className={cn("relative z-10 flex max-h-[90vh] w-full flex-col rounded-2xl bg-white shadow-xl", wide ? "max-w-3xl" : "max-w-md")}>
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4"><h2 className="font-semibold text-neutral-900">{title}</h2><button type="button" aria-label="Close" onClick={onClose} className="text-xl leading-none text-neutral-400 hover:text-neutral-700">×</button></div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="border-t border-neutral-200 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ── table ─────────────────────────────────────────────────────────────────
export interface Column<T> { key: string; header: string; render: (row: T) => ReactNode }

export function DataTable<T>({ columns, rows, loading, empty = "Nothing here yet", emptyAction, skeletonRows = 5, onRowClick }: { columns: Column<T>[]; rows: T[]; loading?: boolean; empty?: string; emptyAction?: ReactNode; skeletonRows?: number; onRowClick?: (row: T) => void }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-(--b2b-hairline) bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-(--b2b-hairline) bg-neutral-50/80"><tr>{columns.map((c) => <th key={c.key} scope="col" className="whitespace-nowrap px-4 py-2.5 text-xs font-medium text-neutral-500">{c.header}</th>)}</tr></thead>
        <tbody className="divide-y divide-(--b2b-hairline)">
          {loading && rows.length === 0 ? Array.from({ length: skeletonRows }, (_, r) => (
            <tr key={r} aria-hidden="true">{columns.map((c) => <td key={c.key} className="px-4 py-3"><div className="h-4 animate-pulse rounded bg-neutral-100" /></td>)}</tr>
          ))
            : rows.length === 0 ? <tr><td colSpan={columns.length} className="px-4 py-12 text-center"><p className="text-neutral-500">{empty}</p>{emptyAction && <div className="mt-3 flex justify-center">{emptyAction}</div>}</td></tr>
            : rows.map((row, i) => (
              <tr
                key={i}
                className={cn("hover:bg-neutral-50", loading && "opacity-60", onRowClick && "cursor-pointer")}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((c) => <td key={c.key} className="px-4 py-3">{c.render(row)}</td>)}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

const PER_PAGE_OPTIONS = [10, 25, 50];

function pageNumbers(page: number, totalPages: number): (number | "gap")[] {
  if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const keep = [...new Set([1, totalPages, page, Math.max(1, page - 1), Math.min(totalPages, page + 1)])].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  keep.forEach((p, i) => { if (i > 0 && p - keep[i - 1] > 1) out.push("gap"); out.push(p); });
  return out;
}

/** Numbered pagination. Pass `total` for the "x–y of n" label and `onPerPageChange` for the page-size picker. */
export function Pager({ page, totalPages, onChange, total, perPage, onPerPageChange }: { page: number; totalPages: number; onChange: (p: number) => void; total?: number; perPage?: number; onPerPageChange?: (n: number) => void }) {
  if (totalPages <= 1 && !onPerPageChange) return null;
  const from = total !== undefined && perPage ? Math.min(total, (page - 1) * perPage + 1) : null;
  const to = total !== undefined && perPage ? Math.min(total, page * perPage) : null;
  const btn = "inline-flex size-8 items-center justify-center rounded-lg text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-600">
      <div className="flex items-center gap-3">
        {from !== null && to !== null && total !== undefined && <span>{total === 0 ? "0 results" : `${from}–${to} of ${total}`}</span>}
        {onPerPageChange && perPage && (
          <label className="flex items-center gap-1.5">
            <span className="text-neutral-500">Per page</span>
            <select value={perPage} onChange={(e) => onPerPageChange(Number(e.target.value))} className="rounded-[10px] border border-(--b2b-hairline) bg-white px-2 py-1 text-sm">
              {PER_PAGE_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
      </div>
      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-1">
          <button type="button" aria-label="Previous page" className={cn(btn, "border border-(--b2b-hairline) hover:bg-neutral-50")} disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft className="size-4" /></button>
          {pageNumbers(page, totalPages).map((p, i) => p === "gap"
            ? <span key={`g${i}`} className="px-1 text-neutral-400">…</span>
            : <button key={p} type="button" aria-current={p === page ? "page" : undefined} className={cn(btn, p === page ? "bg-(--b2b-accent) text-white" : "hover:bg-neutral-100")} onClick={() => onChange(p)}>{p}</button>)}
          <button type="button" aria-label="Next page" className={cn(btn, "border border-(--b2b-hairline) hover:bg-neutral-50")} disabled={page >= totalPages} onClick={() => onChange(page + 1)}><ChevronRight className="size-4" /></button>
        </nav>
      )}
    </div>
  );
}

/** Search box with a clear button; the caller owns debouncing. */
export function SearchInput({ value, onChange, placeholder = "Search…", label = "Search", className }: { value: string; onChange: (v: string) => void; placeholder?: string; label?: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
      <input aria-label={label} type="search" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={cn(fieldClass(), "pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden")} />
      {value && <button type="button" aria-label="Clear search" onClick={() => onChange("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-neutral-400 hover:text-neutral-700"><X className="size-4" /></button>}
    </div>
  );
}

// ── time ──────────────────────────────────────────────────────────────────
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), intervalMs); return () => clearInterval(id); }, [intervalMs]);
  return now;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Live mm:ss countdown to `expiresAt` (red under two minutes). */
export function Countdown({ expiresAt }: { expiresAt: string }) {
  const now = useNow(1000);
  const ms = new Date(expiresAt).getTime() - now;
  if (ms <= 0) return <span className="font-medium text-red-600">Expired</span>;
  const t = Math.floor(ms / 1000);
  const h = Math.floor(t / 3600);
  return <span className={cn("font-mono tabular-nums", t < 120 ? "text-red-600" : "text-neutral-800")}>{h > 0 ? `${h}:` : ""}{pad(Math.floor((t % 3600) / 60))}:{pad(t % 60)}</span>;
}

// ── shared building blocks (reuse these instead of re-rolling markup per screen) ──

/** Large header for a single entity (agency, booking…): icon tile, name, pills, meta line and optional meters on the right. */
export function EntityHeader({ title, icon: Icon, pills, meta, meters, action }: { title: string; icon?: LucideIcon; pills?: ReactNode; meta?: ReactNode; meters?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
      <div className="flex min-w-0 items-center gap-4">
        {Icon && <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-neutral-800 text-white shadow-(--b2b-shadow)"><Icon className="size-7" /></span>}
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight text-neutral-900">{title}</h1>
          {(pills || meta) && <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-neutral-500">{pills}{meta}</div>}
        </div>
      </div>
      {(meters || action) && <div className="flex flex-wrap items-center gap-6">{meters}{action}</div>}
    </div>
  );
}

/** Small vertical-bar meter with a label and "value / max" readout (the Sales / Profit / Customer cluster). */
export function Meter({ label, value, max, display, tone = "blue" }: { label: string; value: number; max: number; display?: ReactNode; tone?: "blue" | "red" | "green" | "amber" }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const fill = { blue: "bg-sky-600", red: "bg-red-500", green: "bg-green-600", amber: "bg-amber-500" }[tone];
  return (
    <div className="flex items-center gap-2.5">
      <div role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} className="relative h-10 w-1.5 overflow-hidden rounded-full bg-neutral-200/80">
        <div className={cn("absolute inset-x-0 bottom-0 rounded-full", fill)} style={{ height: `${pct}%` }} />
      </div>
      <div><p className="text-xs text-neutral-500">{label}</p><p className="text-sm font-semibold text-neutral-900">{display ?? value}</p></div>
    </div>
  );
}

/** Pill-shaped toggle group, e.g. D / M / Y / All. */
export function SegmentedControl<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-(--b2b-hairline) bg-neutral-50 p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={cn("rounded-md px-3 py-1 text-xs font-medium transition-colors", o.value === value ? "bg-white text-neutral-900 shadow-(--b2b-shadow)" : "text-neutral-500 hover:text-neutral-800")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Row above a table: search + filters on the left, actions (Export, Add new…) on the right. */
export function TableToolbar({ search, filters, actions }: { search?: ReactNode; filters?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{search}{filters}</div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Rounded chip with an initials avatar, used for people / agencies in table cells. */
export function AvatarChip({ name, sub }: { name: string; sub?: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-(--b2b-hairline) bg-white py-0.5 pl-0.5 pr-3 text-sm shadow-(--b2b-shadow)">
      <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-full bg-neutral-200 text-[10px] font-semibold text-neutral-700">{initials}</span>
      <span className="font-medium text-neutral-800">{name}</span>
      {sub && <span className="text-xs text-neutral-400">{sub}</span>}
    </span>
  );
}

/** Card with a title row (title, optional control on the right) – the frame for charts and tables. */
export function Panel({ title, description, action, children, className }: { title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="font-semibold text-neutral-900">{title}</h2>{description && <p className="mt-0.5 text-xs text-neutral-500">{description}</p>}</div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export interface RowAction { label: string; icon: LucideIcon; onClick?: () => void; href?: string; /** Hide entirely (e.g. no permission). */ hidden?: boolean; /** Show greyed out with `reason` as the tooltip (e.g. wrong status). */ disabled?: boolean; reason?: string; tone?: "default" | "danger" }

/** Icon-button cluster for table rows and page headers. Actions the user may not perform are hidden; ones blocked by state are disabled with a tooltip. */
export function RowActions({ actions, className }: { actions: RowAction[]; className?: string }) {
  const visible = actions.filter((a) => !a.hidden);
  if (visible.length === 0) return null;
  const base = "inline-flex size-8 items-center justify-center rounded-lg text-neutral-500 transition-colors";
  return (
    <div className={cn("flex items-center justify-end gap-0.5", className)} onClick={(e) => e.stopPropagation()}>
      {visible.map((a) => {
        const Icon = a.icon;
        const tone = a.tone === "danger" ? "hover:bg-red-50 hover:text-red-600" : "hover:bg-neutral-100 hover:text-neutral-900";
        const title = a.disabled && a.reason ? `${a.label} — ${a.reason}` : a.label;
        if (a.href && !a.disabled) return <Link key={a.label} href={a.href} title={title} aria-label={a.label} className={cn(base, tone)}><Icon className="size-4" aria-hidden="true" /></Link>;
        return <button key={a.label} type="button" title={title} aria-label={a.label} disabled={a.disabled} onClick={a.onClick} className={cn(base, tone, "disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-neutral-500")}><Icon className="size-4" aria-hidden="true" /></button>;
      })}
    </div>
  );
}

/** Confirmation for destructive or hard-to-undo actions. */
export function ConfirmDialog({ open, onClose, title, children, confirmLabel, cancelLabel = "Keep", danger, loading, error, onConfirm }: { open: boolean; onClose: () => void; title: string; children?: ReactNode; confirmLabel: string; cancelLabel?: string; danger?: boolean; loading?: boolean; error?: string | null; onConfirm: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title={title} footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={onClose}>{cancelLabel}</Btn><Btn variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>{confirmLabel}</Btn></div>}>
      <div className="space-y-3 text-sm text-neutral-700">{error && <Alert variant="error">{error}</Alert>}{children}</div>
    </Modal>
  );
}
