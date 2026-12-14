import { useMemo, useState } from "react";
import { PageCard } from "@/components/layout/PageCard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { usePartnerPackagePrices, useSavePartnerPackagePrices } from "@/hooks/queries/useB2B";
import { usePackages } from "@/hooks/queries/usePackages";
import { usePermission } from "@/hooks/usePermission";
import { getDetailedErrorMessage } from "@/lib/apiError";
import type { PartnerPackagePriceInput, PriceCurrency } from "@/services/b2b.service";

const CURRENCIES: PriceCurrency[] = ["NPR", "INR", "USD"];
const key = (packageId: string, c: PriceCurrency) => `${packageId}:${c}`;
const MONEY = /^\d{1,10}(\.\d{1,2})?$/;

/**
 * Per-agency package prices in NPR / INR / USD. Each package row saves on its own and only
 * touches this agency; the agency sees these in its portal (never on the public website).
 */
export function PartnerPackagePrices({ partnerId }: { partnerId: string; currency?: string }) {
  const canRead = usePermission("read:b2b_contract");
  const canEdit = usePermission("update:b2b_contract");
  const prices = usePartnerPackagePrices(partnerId, canRead);
  const packages = usePackages({ isActive: true, perPage: 100 });
  const save = useSavePartnerPackagePrices(partnerId);

  const saved = useMemo(() => new Map((prices.data?.data ?? []).map((r) => [key(r.packageId, r.currency), String(Number(r.price))])), [prices.data]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ variant: "success" | "error"; text: string } | null>(null);

  if (!canRead) return null;

  const value = (packageId: string, c: PriceCurrency) => drafts[key(packageId, c)] ?? saved.get(key(packageId, c)) ?? "";
  const isDirty = (packageId: string) => CURRENCIES.some((c) => value(packageId, c).trim() !== (saved.get(key(packageId, c)) ?? ""));

  const saveRow = (packageId: string, title: string) => {
    const payload: PartnerPackagePriceInput[] = [];
    for (const c of CURRENCIES) {
      const v = value(packageId, c).trim();
      if (v === (saved.get(key(packageId, c)) ?? "")) continue;
      if (v !== "" && !MONEY.test(v)) { setNotice({ variant: "error", text: `${title}: ${c} must be a non-negative amount with at most 2 decimals.` }); return; }
      payload.push({ packageId, currency: c, price: v === "" ? null : v });
    }
    if (payload.length === 0) return;
    setNotice(null); setSavingId(packageId);
    save.mutate(payload, {
      onSuccess: () => {
        setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith(`${packageId}:`))));
        setNotice({ variant: "success", text: `Saved prices for ${title}.` });
      },
      onError: (e) => setNotice({ variant: "error", text: getDetailedErrorMessage(e) }),
      onSettled: () => setSavingId(null),
    });
  };

  const items = packages.data?.data.items ?? [];

  return (
    <PageCard>
      <h2 className="mb-1 font-semibold text-gray-900">Package pricing</h2>
      <p className="mb-3 text-xs text-gray-500">
        Prices per person for this agency only, in NPR, INR and USD. Leave a currency blank to show no price. Shown in this agency's portal; never on the public website or to other agencies.
      </p>
      {notice && <div className="mb-3"><Alert variant={notice.variant} message={notice.text} /></div>}
      {prices.isLoading || packages.isLoading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <p className="text-sm text-gray-500">No active packages.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="py-2 pr-3 font-medium">Package</th>
                {CURRENCIES.map((c) => <th key={c} className="px-2 py-2 font-medium">{c}</th>)}
                {canEdit && <th className="py-2 pl-2" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((pkg) => (
                <tr key={pkg.id}>
                  <td className="py-2 pr-3 font-medium text-gray-900">{pkg.title}</td>
                  {CURRENCIES.map((c) => (
                    <td key={c} className="px-2 py-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text" inputMode="decimal" aria-label={`${pkg.title} price in ${c}`} disabled={!canEdit} placeholder="—"
                          value={value(pkg.id, c)}
                          onChange={(e) => setDrafts((d) => ({ ...d, [key(pkg.id, c)]: e.target.value }))}
                          className="w-28 rounded-md border border-gray-300 px-2 py-1 text-right tabular-nums disabled:bg-gray-50"
                        />
                        <span className="text-xs font-medium text-gray-500">{c}</span>
                      </div>
                    </td>
                  ))}
                  {canEdit && (
                    <td className="py-2 pl-2 text-right">
                      <Button size="sm" disabled={!isDirty(pkg.id) || savingId !== null} isLoading={savingId === pkg.id} onClick={() => saveRow(pkg.id, pkg.title)}>Save</Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PageCard>
  );
}
