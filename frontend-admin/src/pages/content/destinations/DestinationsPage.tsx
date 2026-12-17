import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Badge } from "@/components/ui/Badge";
import { Pagination } from "@/components/table/Pagination";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { usePermission } from "@/hooks/usePermission";
import { useDestinations } from "@/hooks/useDestinations";
import { useDeleteCategory } from "@/hooks/queries/useCategories";
import { getErrorMessage } from "@/lib/apiError";
import { tourTypeLabel } from "@/lib/tourTypes";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import { DestinationDrawer } from "./DestinationDrawer";
import type { Category } from "@/types/category";

const PAGE_SIZE = 10;

export default function DestinationsPage() {
  const { typeId, destinations, tourTypes, packages, isLoading, isError } = useDestinations();
  const canCreate = usePermission("create:category");
  const canEdit = usePermission("update:category");
  const canDelete = usePermission("delete:category");
  const [creating, setCreating] = useState(false);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteDestination = useDeleteCategory();

  useEffect(() => {
    document.title = `Destinations | ${COMPANY_INFO.name} Admin`;
  }, []);

  const totalPages = Math.max(1, Math.ceil(destinations.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = destinations.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const inDestination = (id: string) => packages.filter((p) => p.destinationId === id);

  const columns: DataTableColumn<Category>[] = [
    {
      key: "image",
      header: "Image",
      render: (d) => {
        const own = d.imageUrl;
        const fallback = inDestination(d.id).find((p) => p.imageUrl)?.imageUrl;
        const src = own ?? fallback;
        return src ? (
          <div className="flex items-center gap-2">
            <img src={src} alt="" className="h-10 w-14 rounded object-cover" />
            {!own && <span className="text-[10px] text-gray-400">from package</span>}
          </div>
        ) : (
          <span className="rounded border border-dashed border-gray-300 px-2 py-1 text-xs text-gray-400">No image</span>
        );
      },
    },
    {
      key: "title",
      header: "Destination",
      render: (d) => (
        <Link to={PATHS.DESTINATION_DETAIL(d.id)} className="font-medium text-indigo-600 hover:underline">{d.title}</Link>
      ),
    },
    { key: "slug", header: "Slug", render: (d) => <span className="text-xs text-gray-500">{d.slug ?? "—"}</span> },
    { key: "packages", header: "Packages", render: (d) => String(inDestination(d.id).length) },
    {
      key: "types",
      header: "Tour category",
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
    ...(canEdit || canDelete
      ? [
          {
            key: "actions",
            header: "",
            render: (d: Category) => (
              <div className="flex gap-2">
                {canEdit && <Button variant="secondary" size="sm" onClick={() => setEditing(d)}>Edit</Button>}
                {canDelete && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(d);
                    }}
                  >
                    Delete
                  </Button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Destinations"
        action={canCreate && typeId ? <Button onClick={() => setCreating(true)}>+ Add Destination</Button> : undefined}
      />
      <p className="max-w-2xl text-sm text-gray-600">Open a destination to see its tour types and packages, or to add a package to it.</p>
      {isError && <Alert variant="error" message="Failed to load destinations." />}
      {deleteError && <Alert variant="error" message={deleteError} onClose={() => setDeleteError(null)} />}
      <PageCard padding="sm">
        <DataTable columns={columns} data={pageItems} isLoading={isLoading} emptyMessage="No destinations yet." />
        {destinations.length > PAGE_SIZE && (
          <Pagination page={currentPage} totalPages={totalPages} total={destinations.length} limit={PAGE_SIZE} onPageChange={setPage} />
        )}
      </PageCard>
      {creating && typeId && <DestinationDrawer destination={null} typeId={typeId} onClose={() => setCreating(false)} />}
      {editing && typeId && <DestinationDrawer key={editing.id} destination={editing} fallbackImage={inDestination(editing.id).find((p) => p.imageUrl)?.imageUrl} typeId={typeId} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Delete Destination"
        message={
          deleteTarget && inDestination(deleteTarget.id).length > 0
            ? `"${deleteTarget.title}" has ${inDestination(deleteTarget.id).length} package(s). Deleting it removes it from the website, and those packages will no longer be listed under it. Delete anyway?`
            : `Are you sure you want to delete "${deleteTarget?.title}"?`
        }
        isLoading={deleteDestination.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteDestination.mutate(deleteTarget.id, {
            onSuccess: () => setDeleteTarget(null),
            onError: (err) => {
              setDeleteError(getErrorMessage(err));
              setDeleteTarget(null);
            },
          });
        }}
      />
    </div>
  );
}
