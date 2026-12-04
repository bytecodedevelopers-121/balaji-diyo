import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { usePermission } from "@/hooks/usePermission";
import { useDestinations } from "@/hooks/useDestinations";
import { tourTypeLabel } from "@/lib/tourTypes";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import { DestinationDrawer } from "./DestinationDrawer";
import type { Package } from "@/types/package";

function PackageList({ items }: { items: Package[] }) {
  if (items.length === 0) return <p className="text-sm text-gray-500">No packages yet.</p>;
  return (
    <ul className="divide-y divide-gray-100">
      {items.map((p) => (
        <li key={p.id} className="flex items-center justify-between gap-4 py-2.5">
          <Link to={PATHS.PACKAGE_DETAIL(p.id)} className="text-sm font-medium text-indigo-600 hover:underline">{p.title}</Link>
          {!p.isActive && <span className="text-xs text-gray-500">Hidden</span>}
        </li>
      ))}
    </ul>
  );
}

/** One destination: its tour types, and the packages of each type. */
export default function DestinationDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { typeId, destinations, tourTypes, packages, isLoading, isError } = useDestinations();
  const canCreate = usePermission("create:travel");
  const canEdit = usePermission("update:category");
  const [editing, setEditing] = useState(false);

  const destination = destinations.find((d) => d.id === id);
  const own = packages.filter((p) => p.destinationId === id);
  const typeIds = new Set(tourTypes.map((t) => t.id));
  const untyped = own.filter((p) => !(p.categories ?? []).some((c) => typeIds.has(c.id)));

  useEffect(() => {
    document.title = `${destination?.title ?? "Destination"} | ${COMPANY_INFO.name} Admin`;
  }, [destination?.title]);

  const create = (tourTypeId: string) => navigate(`${PATHS.PACKAGE_CREATE}?destination=${id}&type=${tourTypeId}`);

  return (
    <div className="space-y-6">
      <PageHeader
        title={destination?.title ?? "Destination"}
        isLoading={isLoading}
        backHref={PATHS.DESTINATIONS}
        action={canEdit && destination ? <Button variant="secondary" onClick={() => setEditing(true)}>Edit Destination</Button> : undefined}
      />
      {isError && <Alert variant="error" message="Failed to load the destination." />}
      {!isLoading && !destination && <Alert variant="error" message="Destination not found." />}

      {destination &&
        tourTypes.map((type) => {
          const items = own.filter((p) => (p.categories ?? []).some((c) => c.id === type.id));
          return (
            <PageCard key={type.id}>
              <div className="mb-3 flex items-center justify-between gap-4">
                <h2 className="text-base font-semibold text-gray-900">{tourTypeLabel(type)} ({items.length})</h2>
                {canCreate && <Button variant="secondary" onClick={() => create(type.id)}>+ Create Package</Button>}
              </div>
              <PackageList items={items} />
            </PageCard>
          );
        })}

      {destination && untyped.length > 0 && (
        <PageCard>
          <h2 className="mb-3 text-base font-semibold text-gray-900">No type selected ({untyped.length})</h2>
          <PackageList items={untyped} />
        </PageCard>
      )}

      {editing && destination && typeId && (
        <DestinationDrawer destination={destination} typeId={typeId} onClose={() => setEditing(false)} />
      )}
    </div>
  );
}
