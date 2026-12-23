import type { ButtonHTMLAttributes, ReactNode } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/utils";
import { adminButtonClass, type AdminButtonSize, type AdminButtonVariant } from "./admin-kit-styles";

/**
 * Neutral, B2B-scoped admin primitives (slate canvas, white cards, one dark accent).
 * Kept separate from the app-wide `Button` / `Tabs` / `PageCard` / `DataTable`, which carry the
 * brand theme for the rest of the admin, so restyling the partner screens touches nothing else.
 */

// ── Layout ───────────────────────────────────────────────────────────────────

/** Full-bleed slate canvas for a page inside the dashboard content area (navbar is h-16). */
export function AdminCanvas({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("-mx-6 -mt-6 -mb-6 min-h-[calc(100dvh-4rem)] bg-slate-50 px-6 py-6 text-slate-900", className)}>
      {children}
    </div>
  );
}

export function AdminCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-slate-200/80 bg-white shadow-xs", className)}>{children}</div>;
}

/** Section heading used inside cards. */
export function SectionTitle({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}

// ── Buttons ──────────────────────────────────────────────────────────────────

interface AdminButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AdminButtonVariant;
  size?: AdminButtonSize;
  isLoading?: boolean;
}

export function AdminButton({ variant = "primary", size = "md", isLoading = false, disabled, className, children, type = "button", ...rest }: AdminButtonProps) {
  return (
    <button type={type} disabled={disabled || isLoading} aria-busy={isLoading || undefined} className={adminButtonClass(variant, size, className)} {...rest}>
      {isLoading && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

// ── Tabs ─────────────────────────────────────────────────────────────────────

export interface UnderlineTab<V extends string = string> {
  value: V;
  label: string;
  count?: number | null;
}

/**
 * Underline tab bar. Put it inside a container with `border-b border-slate-200`; the list overlaps
 * that border by 1px so the active indicator sits on it. The overlap lives on the list itself (not
 * on the buttons), so nothing overflows and no stray scrollbar arrows appear.
 */
export function UnderlineTabs<V extends string>({ tabs, value, onChange, label, className }: {
  tabs: UnderlineTab<V>[];
  value: V;
  onChange: (value: V) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={cn("-mb-px flex items-stretch gap-6 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value || "all"}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              "relative inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap text-sm font-medium outline-none transition-colors",
              "focus-visible:text-slate-900 focus-visible:after:absolute focus-visible:after:inset-x-0 focus-visible:after:inset-y-2 focus-visible:after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-slate-900/20",
              active ? "text-slate-900" : "text-slate-500 hover:text-slate-800",
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={cn("min-w-5 rounded-full px-1.5 py-px text-center text-[11px] font-medium tabular-nums", active ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600")}>
                {t.count ?? "–"}
              </span>
            )}
            <span aria-hidden className={cn("absolute inset-x-0 bottom-0 h-0.5 rounded-full transition-colors", active ? "bg-slate-900" : "bg-transparent")} />
          </button>
        );
      })}
    </div>
  );
}

// ── Status pill ──────────────────────────────────────────────────────────────

export type PillTone = "emerald" | "amber" | "red" | "slate";

const PILL: Record<PillTone, { wrap: string; dot: string }> = {
  emerald: { wrap: "bg-emerald-50 text-emerald-700 ring-emerald-600/15", dot: "bg-emerald-500" },
  amber: { wrap: "bg-amber-50 text-amber-800 ring-amber-600/20", dot: "bg-amber-500" },
  red: { wrap: "bg-red-50 text-red-700 ring-red-600/15", dot: "bg-red-500" },
  slate: { wrap: "bg-slate-50 text-slate-700 ring-slate-500/15", dot: "bg-slate-400" },
};

export function Pill({ tone, children, dot = true }: { tone: PillTone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", PILL[tone].wrap)}>
      {dot && <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", PILL[tone].dot)} />}
      {children}
    </span>
  );
}

// ── Table bits ───────────────────────────────────────────────────────────────

/** Compact footer pager: "Showing 1–15 of 42" · Prev / Next. */
export function TablePager({ page, totalPages, total, perPage, noun, onPageChange, disabled }: {
  page: number;
  totalPages: number;
  total: number;
  perPage: number;
  noun: [singular: string, plural: string];
  onPageChange: (page: number) => void;
  disabled?: boolean;
}) {
  const start = total === 0 ? 0 : (page - 1) * perPage + 1;
  const end = Math.min(page * perPage, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-[13px] text-slate-500">
      <p className="tabular-nums">
        {totalPages > 1 ? <>Showing <span className="font-medium text-slate-700">{start}–{end}</span> of </> : null}
        <span className="font-medium text-slate-700">{total}</span> {total === 1 ? noun[0] : noun[1]}
      </p>
      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          <span className="tabular-nums">Page {page} of {totalPages}</span>
          <AdminButton variant="secondary" size="sm" className="w-8 px-0" aria-label="Previous page" disabled={disabled || page <= 1} onClick={() => onPageChange(page - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </AdminButton>
          <AdminButton variant="secondary" size="sm" className="w-8 px-0" aria-label="Next page" disabled={disabled || page >= totalPages} onClick={() => onPageChange(page + 1)}>
            <ChevronRight className="h-4 w-4" />
          </AdminButton>
        </div>
      )}
    </div>
  );
}
