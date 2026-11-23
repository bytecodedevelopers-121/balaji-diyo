"use client";

import { forwardRef, useEffect, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { cn } from "@/lib/utils";

// ── layout ────────────────────────────────────────────────────────────────
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm", className)}>{children}</div>;
}

export function PageHeader({ title, back, action, subtitle }: { title: string; back?: { href: string; label: string }; action?: ReactNode; subtitle?: string }) {
  return (
    <div className="mb-6">
      {back && <Link href={back.href} className="mb-1 inline-block text-sm text-neutral-500 hover:text-neutral-800">← {back.label}</Link>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-neutral-900">{title}</h1>
        {action && <div className="flex items-center gap-2">{action}</div>}
      </div>
      {subtitle && <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>}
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
  <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", BADGE[color])}>{label}</span>
);

// ── controls ──────────────────────────────────────────────────────────────
const VARIANT = {
  primary: "bg-neutral-900 text-white hover:bg-neutral-700",
  secondary: "bg-neutral-100 text-neutral-900 hover:bg-neutral-200",
  outline: "border border-neutral-300 text-neutral-800 hover:bg-neutral-50",
  danger: "bg-red-600 text-white hover:bg-red-700",
  ghost: "text-neutral-700 hover:bg-neutral-100",
} as const;

export function Btn({ variant = "primary", size = "md", loading, className, children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANT; size?: "sm" | "md"; loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={cn("inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50", size === "sm" ? "px-3 py-1.5 text-sm" : "px-4 py-2 text-sm", VARIANT[variant], className)}
    >
      {loading && <Spinner className="size-4 border-white/40 border-t-white" />}
      {children}
    </button>
  );
}

interface FieldShell { label?: string; error?: string; hint?: string; required?: boolean }
const fieldClass = (error?: string) =>
  cn("w-full rounded-lg border bg-white px-3 py-2 text-sm text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 focus:ring-2 disabled:cursor-not-allowed disabled:bg-neutral-50", error ? "border-red-400 focus:ring-red-300" : "border-neutral-300 focus:border-primary-500 focus:ring-primary-200");

function Shell({ label, error, hint, required, id, children }: FieldShell & { id?: string; children: ReactNode }) {
  return (
    <div>
      {label && <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-neutral-700">{label}{required && <span className="ml-0.5 text-red-500">*</span>}</label>}
      {children}
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : hint ? <p className="mt-1 text-xs text-neutral-500">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldShell>(function Input({ label, error, hint, required, className, id, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  return <Shell label={label} error={error} hint={hint} required={required} id={fid}><input ref={ref} id={fid} required={required} className={cn(fieldClass(error), className)} {...rest} /></Shell>;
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

export function DataTable<T>({ columns, rows, loading, empty = "Nothing here yet", onRowClick }: { columns: Column<T>[]; rows: T[]; loading?: boolean; empty?: string; onRowClick?: (row: T) => void }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-neutral-200 bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-neutral-900"><tr>{columns.map((c) => <th key={c.key} className="whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-white">{c.header}</th>)}</tr></thead>
        <tbody className="divide-y divide-neutral-100">
          {loading ? <tr><td colSpan={columns.length} className="px-4 py-10 text-center"><Spinner /></td></tr>
            : rows.length === 0 ? <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-neutral-500">{empty}</td></tr>
            : rows.map((row, i) => (
              <tr key={i} className={cn("hover:bg-neutral-50", onRowClick && "cursor-pointer")} onClick={onRowClick ? () => onRowClick(row) : undefined}>
                {columns.map((c) => <td key={c.key} className="px-4 py-3">{c.render(row)}</td>)}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-end gap-3 text-sm text-neutral-600">
      <Btn variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Btn>
      <span>Page {page} of {totalPages}</span>
      <Btn variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next</Btn>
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
