import { PageCard } from "@/components/layout/PageCard";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Spinner";
import { usePartnerContracts } from "@/hooks/queries/useB2B";
import { usePackages } from "@/hooks/queries/usePackages";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney } from "@/components/b2b/b2b-helpers";
import { formatDate } from "@/lib/formatDate";

/**
 * Read-only: the NET price this agent pays per package. Prices are edited on the
 * package itself (Pricing section), never here.
 */
export function PartnerPackagePrices({ partnerId, currency }: { partnerId: string; currency: string }) {
  const canRead = usePermission("read:b2b_contract");
  const contracts = usePartnerContracts(canRead ? partnerId : "");
  const packages = usePackages({ isActive: true, perPage: 100 });

  if (!canRead) return null;

  const own = new Map((contracts.data?.data.items ?? []).map((c) => [c.packageId, c]));
  const rows = (packages.data?.data.items ?? [])
    .map((pkg) => {
      const contract = own.get(pkg.id);
      if (contract && contract.rateType === "NET" && contract.netUnitPrice !== null) {
        return { pkg, price: Number(contract.netUnitPrice), source: "Agent price" as const, until: contract.validTo };
      }
      if (pkg.b2bNetPrice !== null && pkg.b2bNetPrice !== undefined && Number(pkg.b2bNetPrice) > 0) {
        return { pkg, price: Number(pkg.b2bNetPrice), source: "All agents" as const, until: null };
      }
      return null;
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  return (
    <PageCard>
      <h2 className="mb-1 font-semibold text-gray-900">Package prices</h2>
      <p className="mb-3 text-xs text-gray-500">NET price per person this agent pays. Edit prices on the package.</p>
      {contracts.isLoading || packages.isLoading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-500">No package has an agent price yet.</p>
      ) : (
        <ul className="divide-y divide-gray-100 text-sm">
          {rows.map(({ pkg, price, source, until }) => (
            <li key={pkg.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="font-medium text-gray-900">{pkg.title}</span>
              <span className="flex items-center gap-2">
                {until && <span className="text-xs text-gray-500">until {formatDate(until)}</span>}
                <span className="tabular-nums">{formatMoney(price, currency)}</span>
                <Badge label={source} variant={source === "Agent price" ? "green" : "gray"} size="sm" />
              </span>
            </li>
          ))}
        </ul>
      )}
    </PageCard>
  );
}
