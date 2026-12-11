import { useState, type KeyboardEvent } from "react";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { FormSection } from "@/components/form/FormSection";
import { usePermission } from "@/hooks/usePermission";
import { useAdminPartners, usePackageContracts, useCreateContract, useUpdateContract } from "@/hooks/queries/useB2B";
import { getErrorMessage } from "@/lib/apiError";
import { formatDate } from "@/lib/formatDate";
import type { AdminContract } from "@/types/b2b";

const day = (d: Date) => d.toISOString().slice(0, 10);
const today = () => day(new Date());
const twoYearsOut = () => {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() + 2);
  return day(d);
};

// This section lives inside the package <form>; Enter in a field here must not submit the package.
const blockEnter = (e: KeyboardEvent) => {
  if (e.key === "Enter") e.preventDefault();
};

/**
 * Agent-specific NET prices for one package. An agent listed here pays its own
 * price; every other active agent pays the package's "Agent price (all agents)".
 * Backed by the existing partner contracts (NET only).
 */
export function PackageAgentPrices({ packageId }: { packageId: string }) {
  const canRead = usePermission("read:b2b_contract");
  const canCreate = usePermission("create:b2b_contract");
  const canUpdate = usePermission("update:b2b_contract");

  const contracts = usePackageContracts(packageId);
  const partners = useAdminPartners({ status: "ACTIVE", perPage: 100 });
  const create = useCreateContract();
  const update = useUpdateContract();

  const [partnerId, setPartnerId] = useState("");
  const [price, setPrice] = useState("");
  const [validFrom, setValidFrom] = useState(today());
  const [validTo, setValidTo] = useState(twoYearsOut());
  const [error, setError] = useState<string | null>(null);

  if (!canRead) return null;

  const rows = contracts.data?.data.items ?? [];
  const taken = new Set(rows.filter((c) => c.isActive).map((c) => c.partnerId));
  const options = (partners.data?.data.items ?? [])
    .filter((p) => !taken.has(p.id))
    .map((p) => ({ value: p.id, label: `${p.legalName} (${p.partnerCode})` }));

  const add = async () => {
    setError(null);
    if (!partnerId) return setError("Choose an agent.");
    if (price === "" || Number(price) < 0) return setError("Enter a NET price.");
    try {
      await create.mutateAsync({
        partnerId, packageId, rateType: "NET", netUnitPrice: Number(price), commissionPct: null,
        validFrom, validTo, blackoutDates: [], minPax: null, maxPax: null, cutoffHours: 48, isActive: true,
      });
      setPartnerId("");
      setPrice("");
    } catch (e) {
      setError(getErrorMessage(e, "Could not save the agent price."));
    }
  };

  const toggle = async (c: AdminContract) => {
    setError(null);
    try {
      await update.mutateAsync({ id: c.id, isActive: !c.isActive });
    } catch (e) {
      setError(getErrorMessage(e, "Could not update the agent price."));
    }
  };

  return (
    <FormSection
      title="Agent-wise prices"
      description="Override the all-agents price for specific agents. Agents not listed here pay the all-agents price."
    >
      <div className="space-y-4 sm:col-span-2" onKeyDown={blockEnter}>
        {error && <Alert variant="error" message={error} />}

        {contracts.isLoading ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-gray-500">No agent-specific prices yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2">Agent</th>
                  <th className="px-3 py-2">NET price</th>
                  <th className="px-3 py-2">Valid</th>
                  <th className="px-3 py-2">Status</th>
                  {canUpdate && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2">
                      <p className="font-medium">{c.partner.legalName}</p>
                      <p className="text-xs text-gray-500">{c.partner.partnerCode}</p>
                    </td>
                    <td className="px-3 py-2">
                      {c.rateType === "NET" && c.netUnitPrice !== null ? Number(c.netUnitPrice) : "Commission (legacy)"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-600">
                      {formatDate(c.validFrom)} – {formatDate(c.validTo)}
                    </td>
                    <td className="px-3 py-2">{c.isActive ? "Active" : "Inactive"}</td>
                    {canUpdate && (
                      <td className="px-3 py-2 text-right">
                        <Button type="button" variant="ghost" size="sm" disabled={update.isPending} onClick={() => toggle(c)}>
                          {c.isActive ? "Deactivate" : "Activate"}
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {canCreate && (
          <div className="grid gap-3 sm:grid-cols-5">
            <div className="sm:col-span-2">
              <Select label="Agent" value={partnerId} placeholder="Select an agent" options={options} onChange={(e) => setPartnerId(e.target.value)} />
            </div>
            <Input label="NET price" type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
            <Input label="Valid from" type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} />
            <Input label="Valid to" type="date" value={validTo} onChange={(e) => setValidTo(e.target.value)} />
            <div className="sm:col-span-5">
              <Button type="button" variant="outline" isLoading={create.isPending} onClick={add}>
                Add agent price
              </Button>
            </div>
          </div>
        )}
      </div>
    </FormSection>
  );
}
