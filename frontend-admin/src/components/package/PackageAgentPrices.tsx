import { useImperativeHandle, useMemo, useState, type KeyboardEvent, type Ref } from "react";
import { Trash2, Undo2 } from "lucide-react";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { FormSection } from "@/components/form/FormSection";
import { usePermission } from "@/hooks/usePermission";
import { useAdminPartners, usePackageAgentPrices, useSavePackageAgentPrices } from "@/hooks/queries/useB2B";
import { getErrorMessage } from "@/lib/apiError";
import { toast } from "@/lib/toast";
import { cn } from "@/utils";
import type { PackageAgentPriceInput } from "@/services/b2b.service";
import { FX_CURRENCIES, USD_MONEY as MONEY, formatRupees, previewConversion } from "@/components/b2b/agent-price-fx";
import { FxRateNote } from "@/components/b2b/FxRateNote";
const norm = (v: string) => (v.trim() === "" ? "" : String(Number(v)));

// This section lives inside the package <form>; Enter in a field here must not submit the package.
const blockEnter = (e: KeyboardEvent) => {
  if (e.key === "Enter") e.preventDefault();
};

/** Lets the package form save pending agent prices when "Update Package" is clicked, so they are never dropped silently. */
export interface PackageAgentPricesHandle {
  /** Saves any unsaved agent-price edits. Resolves to null when there is nothing left unsaved, else a message saying why the package was not saved. */
  flush: () => Promise<string | null>;
}

type AgentRow = { partnerId: string; legalName: string; partnerCode: string; currency: string };

/**
 * Agent-wise NET prices for one package, entered in USD only. These are the same per-agency prices as the
 * agency's Pricing tab. NPR / INR are read-only previews at the live NRB rate; an NPR / INR agency is charged
 * that conversion when it books.
 */
export function PackageAgentPrices({ packageId, ref }: { packageId: string; ref?: Ref<PackageAgentPricesHandle> }) {
  const canRead = usePermission("read:b2b_contract");
  const canEdit = usePermission("update:b2b_contract");

  const prices = usePackageAgentPrices(packageId, canRead);
  const partners = useAdminPartners({ status: "ACTIVE", perPage: 100 });
  const save = useSavePackageAgentPrices(packageId);

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [added, setAdded] = useState<AgentRow[]>([]);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [pick, setPick] = useState("");
  const [error, setError] = useState<string | null>(null);

  const fx = prices.data?.data.fx;
  const saved = useMemo(() => new Map((prices.data?.data.items ?? []).map((r) => [r.partnerId, String(Number(r.priceUsd))])), [prices.data]);

  const rows = useMemo(() => {
    const byId = new Map<string, AgentRow>();
    for (const r of prices.data?.data.items ?? []) {
      if (!byId.has(r.partnerId)) byId.set(r.partnerId, { partnerId: r.partnerId, legalName: r.partner.legalName, partnerCode: r.partner.partnerCode, currency: r.partner.currency });
    }
    for (const a of added) if (!byId.has(a.partnerId)) byId.set(a.partnerId, a);
    return [...byId.values()];
  }, [prices.data, added]);

  const changes = useMemo(() => {
    const out: (PackageAgentPriceInput & { invalid: boolean; value: string })[] = [];
    for (const partnerId of removed) {
      if (saved.has(partnerId)) out.push({ partnerId, value: "", priceUsd: null, invalid: false });
    }
    for (const [partnerId, raw] of Object.entries(drafts)) {
      if (removed.has(partnerId)) continue;
      const value = raw.trim();
      if (norm(value) === (saved.get(partnerId) ?? "")) continue;
      out.push({ partnerId, value, priceUsd: value === "" ? null : value, invalid: value !== "" && !MONEY.test(value) });
    }
    return out;
  }, [drafts, saved, removed]);
  const changed = useMemo(() => new Map(changes.map((c) => [c.partnerId, c])), [changes]);
  const invalidCount = changes.filter((c) => c.invalid).length;

  useImperativeHandle(ref, () => ({
    flush: async () => {
      if (!canEdit) return null;
      const picked = (partners.data?.data.items ?? []).find((p) => p.id === pick);
      if (picked) return `Agent prices: ${picked.legalName} is selected but not added. Click "Add agent", enter a price, then save again (or clear the selection).`;
      if (invalidCount > 0) return `Agent prices: ${invalidCount} ${invalidCount === 1 ? "price is" : "prices are"} not valid. Use a non-negative amount with at most 2 decimals.`;
      if (changes.length === 0) return null;
      setError(null);
      try {
        await save.mutateAsync(changes.map(({ partnerId, priceUsd }) => ({ partnerId, priceUsd })));
        setDrafts({});
        setAdded([]);
        setRemoved(new Set());
        return null;
      } catch (e) {
        const message = getErrorMessage(e, "Could not save the agent prices.");
        setError(message);
        return `Agent prices were not saved: ${message}`;
      }
    },
  }), [canEdit, partners.data, pick, invalidCount, changes, save]);

  if (!canRead) return null;

  const listed = new Set(rows.map((r) => r.partnerId));
  const options = (partners.data?.data.items ?? [])
    .filter((p) => !listed.has(p.id))
    .map((p) => ({ value: p.id, label: `${p.legalName} (${p.partnerCode}) · ${p.currency}` }));

  const value = (partnerId: string) => drafts[partnerId] ?? saved.get(partnerId) ?? "";

  const addAgent = () => {
    const p = (partners.data?.data.items ?? []).find((x) => x.id === pick);
    if (!p) return;
    setAdded((a) => [...a, { partnerId: p.id, legalName: p.legalName, partnerCode: p.partnerCode, currency: p.currency }]);
    setPick("");
  };

  const discard = () => { setDrafts({}); setAdded([]); setRemoved(new Set()); setError(null); };

  // An agent added in this session and never saved is just dropped; a saved price is staged for deletion until "Save agent prices".
  const removeAgent = (partnerId: string) => {
    setDrafts((d) => { const next = { ...d }; delete next[partnerId]; return next; });
    if (saved.has(partnerId)) setRemoved((s) => new Set(s).add(partnerId));
    else setAdded((a) => a.filter((x) => x.partnerId !== partnerId));
  };
  const undoRemove = (partnerId: string) => setRemoved((s) => { const n = new Set(s); n.delete(partnerId); return n; });

  const submit = () => {
    if (changes.length === 0 || invalidCount > 0) return;
    setError(null);
    save.mutate(changes.map(({ partnerId, priceUsd }) => ({ partnerId, priceUsd })), {
      onSuccess: () => {
        setDrafts({});
        setAdded([]);
        setRemoved(new Set());
        toast.success(`Agent prices saved · ${changes.length} ${changes.length === 1 ? "change" : "changes"}`);
      },
      onError: (e) => setError(getErrorMessage(e, "Could not save the agent prices.")),
    });
  };


  return (
    <FormSection
      title="Agent-wise prices"
      description="NET price per person for specific agents, in USD. Agents that settle in NPR or INR are charged the live converted amount shown. Agents not listed here pay the all-agents price if they settle in USD. The same prices appear on each agency's Pricing tab."
    >
      <div className="space-y-4 sm:col-span-2" onKeyDown={blockEnter}>
        {error && <Alert variant="error" message={error} />}
        <FxRateNote fx={fx} />

        {prices.isLoading ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-gray-500">No agent-specific prices yet. Add an agent below.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2">Agent</th>
                  <th className="px-3 py-2 text-right">USD price</th>
                  {FX_CURRENCIES.map((c) => <th key={c} className="px-3 py-2 text-right">{c} (converted)</th>)}
                  {canEdit && <th className="px-3 py-2"><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((r) => (
                  <tr key={r.partnerId} className={cn(removed.has(r.partnerId) && "bg-red-50/60")}>
                    <td className="px-3 py-2">
                      <p className={cn("font-medium", removed.has(r.partnerId) && "text-gray-500 line-through")}>{r.legalName}</p>
                      <p className="text-xs text-gray-500">{r.partnerCode} · books in {r.currency}</p>
                      {removed.has(r.partnerId) && <p className="mt-0.5 text-[11px] font-medium text-red-700">Will be removed on save</p>}
                    </td>
                    {(() => {
                      const cell = changed.get(r.partnerId);
                      const isRemoved = removed.has(r.partnerId);
                      const missing = !isRemoved && value(r.partnerId) === "";
                      return (
                        <td className="px-3 py-2">
                          <div className="relative ml-auto w-32">
                            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-xs font-medium text-gray-400">$</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              autoComplete="off"
                              aria-label={`${r.legalName} price in USD`}
                              aria-invalid={cell?.invalid || undefined}
                              title={cell?.invalid ? "Use a non-negative amount with at most 2 decimals" : undefined}
                              disabled={!canEdit || save.isPending || isRemoved}
                              placeholder="Not set"
                              value={value(r.partnerId)}
                              onChange={(e) => setDrafts((d) => ({ ...d, [r.partnerId]: e.target.value }))}
                              className={cn(
                                "h-9 w-full rounded-lg border bg-white pl-7 pr-2.5 text-right tabular-nums outline-none transition-colors placeholder:text-gray-400 focus:ring-2 disabled:bg-gray-50",
                                cell?.invalid ? "border-red-400 focus:ring-red-400/30"
                                  : cell ? "border-gray-900 ring-1 ring-gray-900 focus:ring-gray-900/20"
                                  : missing ? "border-amber-400 focus:ring-amber-400/30"
                                  : "border-gray-300 focus:border-gray-500 focus:ring-gray-500/20",
                              )}
                            />
                          </div>
                          {missing && <p className="mt-1 text-right text-[11px] font-medium text-amber-700">Needed to book</p>}
                        </td>
                      );
                    })()}
                    {FX_CURRENCIES.map((c) => {
                      const n = previewConversion(value(r.partnerId), c, fx ?? null);
                      const bookable = c === r.currency;
                      return (
                        <td key={c} className="px-3 py-2 text-right tabular-nums">
                          {n === null ? <span className="text-gray-400">—</span> : <span className={bookable ? "font-medium text-gray-900" : "text-gray-600"}>{formatRupees(n, c)}</span>}
                          {bookable && <p className="mt-1 text-[11px] font-medium text-gray-500">Charged</p>}
                        </td>
                      );
                    })}
                    {canEdit && (
                      <td className="px-3 py-2 text-right">
                        {removed.has(r.partnerId) ? (
                          <button
                            type="button"
                            disabled={save.isPending}
                            onClick={() => undoRemove(r.partnerId)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                          >
                            <Undo2 className="h-3.5 w-3.5" /> Undo
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={save.isPending}
                            onClick={() => removeAgent(r.partnerId)}
                            aria-label={`Remove ${r.legalName}`}
                            title="Remove this agent's price"
                            className="inline-flex items-center rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {canEdit && (
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-64 flex-1">
              <Select label="Add an agent" value={pick} placeholder="Select an agent" options={options} onChange={(e) => setPick(e.target.value)} />
            </div>
            <Button type="button" variant="outline" disabled={!pick} onClick={addAgent}>Add agent</Button>
            <div className="ml-auto flex items-center gap-2">
              {changes.length > 0 && <span className="text-sm text-gray-600">{changes.length} unsaved {changes.length === 1 ? "change" : "changes"}{invalidCount > 0 ? ` · ${invalidCount} invalid` : ""}</span>}
              <Button type="button" variant="ghost" disabled={save.isPending || (changes.length === 0 && added.length === 0 && removed.size === 0)} onClick={discard}>Discard</Button>
              <Button type="button" isLoading={save.isPending} disabled={changes.length === 0 || invalidCount > 0} onClick={submit}>Save agent prices</Button>
            </div>
          </div>
        )}
      </div>
    </FormSection>
  );
}
