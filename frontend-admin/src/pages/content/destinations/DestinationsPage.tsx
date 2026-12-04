import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { usePermission } from "@/hooks/usePermission";
import { useDestinations } from "@/hooks/useDestinations";
import { tourTypeLabel } from "@/lib/tourTypes";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import { DestinationDrawer } from "./DestinationDrawer";
import type { Category } from "@/types/category";

export default function DestinationsPage() {
  const { typeId, destinations, tourTypes, packages, isLoading, isError } = useDestinations();
  const canCreate = usePermission("create:category");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    document.title = `Destinations | ${COMPANY_INFO.name} Admin`;
  }, []);

  const inDestination = (id: string) => packages.filter((p) => p.destinationId === id);

  const columns: DataTableColumn<Category>[] = [
    {
      key: "title",
      header: "Destination",
      render: (d) => (
        <Link to={PATHS.DESTINATION_DETAIL(d.id)} className="font-medium text-indigo-600 hover:underline">{d.title}</Link>
      ),
    },
    { key: "packages", header: "Packages", render: (d) => String(inDestination(d.id).length) },
    {
      key: "types",
      header: "Tour types",
      render: (d) => {
        const used = new Set(inDestination(d.id).flatMap((p) => (p.categories ?? []).map((c) => c.id)));
        return tourTypes.filter((t) => used.has(t.id)).map(tourTypeLabel).join(", ") || "—";
      },
    },
    {
      key: "isActive",
      header: "Status",
      render: (d) => <Badge label={d.isActive ? "Active" : "Hidden"} variant={d.isActive ? "green" : "gray"} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Destinations"
        action={canCreate && typeId ? <Button onClick={() => setCreating(true)}>+ Add Destination</Button> : undefined}
      />
      <p className="max-w-2xl text-sm text-gray-600">Open a destination to see its tour types and packages, or to add a package to it.</p>
      {isError && <Alert variant="error" message="Failed to load destinations." />}
      <PageCard padding="sm">
        <DataTable columns={columns} data={destinations} isLoading={isLoading} emptyMessage="No destinations yet." />
      </PageCard>
      {creating && typeId && <DestinationDrawer destination={null} typeId={typeId} onClose={() => setCreating(false)} />}
    </div>
  );
}
