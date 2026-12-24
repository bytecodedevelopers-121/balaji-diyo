import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Download, Loader2 } from "lucide-react";
import { AdminButton, AdminCard, Pill, type PillTone } from "@/components/b2b/admin-kit";
import { AgencyMark } from "@/components/b2b/b2b-ui";
import { PROOF_STATUS_LABEL, daysAgo, isoDay } from "@/components/b2b/b2b-helpers";
import { FilterSelect } from "@/components/b2b/wallet-console";
import { getErrorMessage } from "@/lib/apiError";
import { downloadCsv } from "@/lib/openFile";
import { toast } from "@/lib/toast";
import { PATHS } from "@/constants/PATHS";
import { cn } from "@/utils";
import type { ProofStatus } from "@/types/b2b";

/** Small pieces shared by the B2B operations screens. */

export const linkClass = "font-medium text-slate-900 outline-none hover:underline focus-visible:underline focus-visible:decoration-2";

export function PageHead({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-1 max-w-3xl text-pretty text-sm text-slate-500">{description}</p>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** An agency in a list, linking to its page (optionally to one tab). */
export function AgencyCell({ partner, tab }: { partner?: { id: string; legalName: string; partnerCode: string } | null; tab?: string }) {
  if (!partner) return <span className="text-slate-400">—</span>;
  return (
    <div className="flex items-center gap-3">
      <AgencyMark name={partner.legalName} size="sm" />
      <div className="min-w-0">
        <Link to={`${PATHS.B2B_PARTNER_DETAIL(partner.id)}${tab ? `?tab=${tab}` : ""}`} className={cn(linkClass, "block max-w-[240px] truncate")}>{partner.legalName}</Link>
        <p className="mt-0.5 font-mono text-xs text-slate-500">{partner.partnerCode}</p>
      </div>
    </div>
  );
}

/** Compact date field for filter bars. */
export function DateField({ label, value, onChange, min, max }: { label: string; value: string; onChange: (v: string) => void; min?: string; max?: string }) {
  return (
    <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white pl-3 pr-2 text-[13px] text-slate-500 shadow-xs focus-within:border-slate-400 focus-within:ring-4 focus-within:ring-slate-900/5">
      {label}
      <input type="date" value={value} min={min || undefined} max={max || undefined} onChange={(e) => onChange(e.target.value)} className="bg-transparent font-medium tabular-nums text-slate-700 outline-none" />
    </label>
  );
}

const PRESETS = [
  { value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }, { value: "365", label: "Last 365 days" },
] as const;

/** Report period: a preset or exact dates. */
export function PeriodPicker({ from, to, onChange }: { from: string; to: string; onChange: (p: { from: string; to: string }) => void }) {
  const today = isoDay(new Date());
  const preset = to === today ? PRESETS.find((p) => daysAgo(Number(p.value)) === from)?.value ?? "" : "";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterSelect label="Period" value={preset} onChange={(e) => e.target.value && onChange({ from: daysAgo(Number(e.target.value)), to: today })}>
        <option value="" disabled>Custom period</option>
        {PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
      </FilterSelect>
      <DateField label="From" value={from} max={to} onChange={(v) => onChange({ from: v, to })} />
      <DateField label="To" value={to} min={from} onChange={(v) => onChange({ from, to: v })} />
    </div>
  );
}

export function ExportButton({ url, params, filename, label = "Export CSV", disabled, title, size = "sm" }: {
  url: string; params?: object; filename: string; label?: string; disabled?: boolean; title?: string; size?: "sm" | "md";
}) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const { truncated } = await downloadCsv(url, params, filename);
      if (truncated) toast.error("The export reached its row limit, so some rows are missing. Choose a shorter period or add a filter.");
    } catch (e) {
      toast.error(getErrorMessage(e, "The export failed. Please try again."));
    } finally {
      setBusy(false);
    }
  };
  return <AdminButton variant="secondary" size={size} isLoading={busy} disabled={disabled} title={title} onClick={() => void run()}>{!busy && <Download className="h-4 w-4" />}{label}</AdminButton>;
}

const PROOF_TONE: Record<ProofStatus, PillTone> = { PENDING: "amber", APPROVED: "emerald", REJECTED: "red" };
export function ProofStatusPill({ status }: { status: ProofStatus }) {
  return <Pill tone={PROOF_TONE[status]}>{PROOF_STATUS_LABEL[status]}</Pill>;
}

/** Headline figure. With `onClick` or `to` the whole card opens the place that explains the number. */
export function MoneyCard({ label, value, note, tone, onClick, to }: { label: string; value: ReactNode; note?: ReactNode; tone?: "red" | "amber" | "emerald"; onClick?: () => void; to?: string }) {
  const body = (
    <>
      <span className="block text-xs font-medium text-slate-500">{label}</span>
      <span className={cn("mt-1 block break-words text-lg font-semibold tracking-tight text-slate-900", tone === "red" && "text-red-600", tone === "amber" && "text-amber-700", tone === "emerald" && "text-emerald-700")}>{value}</span>
      {note && <span className="mt-0.5 block text-xs text-slate-500">{note}</span>}
    </>
  );
  const active = "flex h-full w-full flex-col justify-start rounded-xl p-4 text-left outline-none transition-colors hover:bg-slate-50 focus-visible:ring-4 focus-visible:ring-slate-900/15";
  return (
    <AdminCard>
      {to ? <Link to={to} className={active}>{body}</Link> : onClick ? <button type="button" onClick={onClick} className={active}>{body}</button> : <div className="p-4">{body}</div>}
    </AdminCard>
  );
}

export function LoadingBlock({ label = "Loading" }: { label?: string }) {
  return <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 aria-hidden className="h-4 w-4 animate-spin" />{label}…</div>;
}
