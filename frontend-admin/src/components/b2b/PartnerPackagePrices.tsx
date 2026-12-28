import { useMemo, useState } from "react";
import { Package } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { AdminButton, AdminCard, SectionTitle } from "@/components/b2b/admin-kit";
import { TH_CLASS } from "@/components/b2b/admin-kit-styles";
import { usePartnerEffectivePrices, usePartnerPackagePrices, useSavePartnerPackagePrices } from "@/hooks/queries/useB2B";
import { formatMoney } from "@/components/b2b/b2b-helpers";
import { usePermission } from "@/hooks/usePermission";
import { getDetailedErrorMessage, getErrorMessage } from "@/lib/apiError";
import { toast } from "@/lib/toast";
import { cn } from "@/utils";
import type { PartnerEffectivePrice, PartnerPackagePriceInput } from "@/services/b2b.service";
import { FX_CURRENCIES, USD_MONEY as MONEY, formatRupees, previewConversion } from "@/components/b2b/agent-price-fx";
import { FxRateNote } from "@/components/b2b/FxRateNote";

/** Canonical form for comparing an input with the saved price ("1500.00" equals "1500"). */
const norm = (v: string) => {
  const t = v.trim();
  return t === "" || !MONEY.test(t) ? t : String(Number(t));
};

const SOURCE_LABEL: Record<string, string> = { AGENT_PRICE: "This agency's price", PACKAGE_B2B_NET: "All-agents price" };

/** What the agency pays now for one package, with where that price comes from; "Not bookable" when it has no price in its currency. */
function AppliesNow({ e }: { e: PartnerEffectivePrice }) {
  const missing = e.rate.reasons.some((r) => r.code === "NO_PRICE_IN_CURRENCY" || r.code === "NO_AGENT_PRICE");
  if (missing) return <div className="text-right"><p className="font-medium text-amber-700">Not bookable</p><p className="text-[11px] text-slate-500">No price set</p></div>;
  if (e.rate.reasons.some((r) => r.code === "FX_UNAVAILABLE")) return <div className="text-right"><p className="font-medium text-amber-700">Not bookable</p><p className="text-[11px] text-slate-500">No exchange rate</p></div>;
  return (
    <div className="text-right">
      <p className="whitespace-nowrap font-medium tabular-nums text-slate-900">{formatMoney(e.rate.unitPrice, e.rate.currency)}</p>
      <p className="whitespace-nowrap text-[11px] text-slate-500">{SOURCE_LABEL[e.rate.rateSource] ?? "Package rate"}</p>
    </div>
  );
}

/**
 * Per-agency package prices, entered in USD only. NPR / INR are read-only previews at the live NRB rate;
 * the server converts the same way when the agency quotes or books. Edits are saved together in one
 * request (applied atomically). Only this agency is affected; never shown on the public website.
 */
export function PartnerPackagePrices({ partnerId, currency }: { partnerId: string; currency?: string }) {
  const canRead = usePermission("read:b2b_contract");
  const canEdit = usePermission("update:b2b_contract");
  const prices = usePartnerPackagePrices(partnerId, canRead);
  const save = useSavePartnerPackagePrices(partnerId);
  const effective = usePartnerEffectivePrices(partnerId, canRead);

  const fx = prices.data?.data.fx;
  const saved = useMemo(() => new Map((prices.data?.data.items ?? []).map((r) => [r.packageId, String(Number(r.priceUsd))])), [prices.data]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  // Every active package, priced for this agency. It needs only the contract permission, unlike the package list.
  const items = effective.data?.data ?? [];

  // Changed cells only (a draft typed back to the saved value is not a change).
  const changes = useMemo(() => {
    const out: { packageId: string; value: string; invalid: boolean }[] = [];
    for (const [packageId, raw] of Object.entries(drafts)) {
      const value = raw.trim();
      if (norm(value) === (saved.get(packageId) ?? "")) continue;
      out.push({ packageId, value, invalid: value !== "" && !MONEY.test(value) });
    }
    return out;
  }, [drafts, saved]);
  const changed = useMemo(() => new Map(changes.map((c) => [c.packageId, c])), [changes]);
  const invalidCount = changes.filter((c) => c.invalid).length;

  if (!canRead) return null;

  const value = (packageId: string) => drafts[packageId] ?? saved.get(packageId) ?? "";
  const discard = () => { setDrafts({}); setError(null); };

  const submit = () => {
    if (changes.length === 0 || invalidCount > 0) return;
    const payload: PartnerPackagePriceInput[] = changes.map((c) => ({ packageId: c.packageId, priceUsd: c.value === "" ? null : c.value }));
    setError(null);
    save.mutate(payload, {
      onSuccess: () => {
        setDrafts({});
        toast.success(`Pricing saved · ${payload.length} ${payload.length === 1 ? "change" : "changes"}`);
      },
      onError: (e) => setError(getDetailedErrorMessage(e)),
    });
  };

  const loading = prices.isLoading || effective.isLoading;
  const loadError = prices.error ?? effective.error;

  return (
    <AdminCard className="overflow-clip">
      <div className="px-6 pt-6">
        <SectionTitle
          title="Package pricing"
          description={`Set this agency's per-person net price in USD. It books and pays in ${currency ?? "its settlement currency"}${currency && currency !== "USD" ? `, charged at the live USD to ${currency} rate` : ""}. "Applies now" is what it pays today, as its portal shows it: its own price, else the package's all-agents price (USD agencies only). Never visible on the public website or to other agencies.`}
        />
        <div className="mb-4"><FxRateNote fx={fx} /></div>
        {error && <div className="mb-4"><Alert variant="error" message={error} onClose={() => setError(null)} /></div>}
      </div>

      {loading ? (
        <div className="space-y-3 px-6 pb-6" aria-busy>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4">
              <div className="h-4 flex-1 animate-pulse rounded bg-slate-100" />
              {["USD", ...FX_CURRENCIES].map((c) => <div key={c} className="h-9 w-32 animate-pulse rounded-lg bg-slate-100" />)}
            </div>
          ))}
        </div>
      ) : loadError ? (
        <div className="space-y-3 px-6 pb-6">
          <Alert variant="error" message={`Prices could not be loaded: ${getErrorMessage(loadError)}`} />
          <AdminButton variant="secondary" size="sm" onClick={() => { void prices.refetch(); void effective.refetch(); }}>Try again</AdminButton>
        </div>
      ) : items.length === 0 ? (
        <div className="mx-6 mb-6 flex flex-col items-center rounded-lg border border-dashed border-slate-200 py-10 text-center">
          <Package className="h-6 w-6 text-slate-300" />
          <p className="mt-2 text-sm font-medium text-slate-700">No active packages</p>
          <p className="text-[13px] text-slate-500">Activate a package to set agency prices for it.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-sm">
            <thead className="border-y border-slate-200 bg-slate-50/80">
              <tr>
                <th scope="col" className={cn(TH_CLASS, "pl-6 text-left")}>Package</th>
                <th scope="col" className={cn(TH_CLASS, "w-40 text-right")}>Applies now</th>
                {["USD", ...FX_CURRENCIES].map((c) => (
                  <th key={c} scope="col" className={cn(TH_CLASS, "w-40 text-right last:pr-6", c === currency && "text-slate-900")}>
                    {c === "USD" ? "USD price" : `${c} (converted)`}{c === currency && <span className="ml-1.5 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-white">Bookable</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((pkg) => (
                <tr key={pkg.packageId} className="transition-colors hover:bg-slate-50/50">
                  <td className="py-2.5 pl-6 pr-4 font-medium text-slate-900">{pkg.title}</td>
                  <td className="px-4 py-2.5"><AppliesNow e={pkg} /></td>
                  <td className="px-4 py-2.5">
                    {(() => {
                      const cell = changed.get(pkg.packageId);
                      return (
                        <div className="relative ml-auto w-32">
                          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-xs font-medium text-slate-400">$</span>
                          <input
                            id={`price-${pkg.packageId}`}
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            aria-label={`${pkg.title} price in USD`}
                            aria-invalid={cell?.invalid || undefined}
                            title={cell?.invalid ? "Use a non-negative amount with at most 2 decimals" : undefined}
                            disabled={!canEdit || save.isPending}
                            placeholder="Not set"
                            value={value(pkg.packageId)}
                            onChange={(e) => setDrafts((d) => ({ ...d, [pkg.packageId]: e.target.value }))}
                            onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
                            className={cn(
                              "h-9 w-full rounded-lg border bg-white pl-7 pr-2.5 text-right text-sm tabular-nums text-slate-900 shadow-xs outline-none transition-[border-color,box-shadow]",
                              "placeholder:text-slate-400 focus:border-slate-400 focus:ring-4 focus:ring-slate-900/5",
                              "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500",
                              cell?.invalid ? "border-red-500 ring-1 ring-red-500/15 focus:border-red-500 focus:ring-red-500/15"
                                : cell ? "border-slate-900 ring-1 ring-slate-900/10"
                                : "border-slate-200",
                            )}
                          />
                        </div>
                      );
                    })()}
                  </td>
                  {FX_CURRENCIES.map((c) => {
                    const n = previewConversion(value(pkg.packageId), c, fx ?? null);
                    return (
                      <td key={c} className="px-4 py-2.5 text-right tabular-nums last:pr-6">
                        {n === null ? <span className="text-slate-400">—</span> : <span className={cn(c === currency ? "font-medium text-slate-900" : "text-slate-600")}>{formatRupees(n, c)}</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Unsaved-changes bar: sticks to the bottom of the viewport while the table scrolls. */}
      {canEdit && changes.length > 0 && (
        <div role="region" aria-label="Unsaved pricing changes" className="sticky bottom-0 flex flex-col gap-3 border-t border-slate-200 bg-white/95 px-6 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm text-slate-700">
            <span aria-hidden className="h-2 w-2 rounded-full bg-slate-900" />
            <span className="tabular-nums"><span className="font-medium">{changes.length}</span> unsaved {changes.length === 1 ? "change" : "changes"}</span>
            {invalidCount > 0 && <span className="text-red-600">· {invalidCount} invalid (max 2 decimals, no negatives)</span>}
          </p>
          <div className="flex items-center justify-end gap-2">
            <AdminButton variant="ghost" onClick={discard} disabled={save.isPending}>Discard</AdminButton>
            <AdminButton onClick={submit} isLoading={save.isPending} disabled={invalidCount > 0}>
              {save.isPending ? "Saving…" : "Save pricing"}
            </AdminButton>
          </div>
        </div>
      )}
    </AdminCard>
  );
}
