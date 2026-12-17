import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { Button } from "@/components/ui/Button";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Drawer } from "@/components/ui/Drawer";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Checkbox } from "@/components/ui/Checkbox";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { TableActions } from "@/components/table/TableActions";
import { usePermission } from "@/hooks/usePermission";
import { useCategories, useCreateCategory, useDeleteCategory } from "@/hooks/queries/useCategories";
import { useCategoryTypes } from "@/hooks/queries/useCategoryTypes";
import { useSafeMutation } from "@/hooks/useSafeMutation";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { categoryService } from "@/services/category.service";
import { getErrorMessage } from "@/lib/apiError";
import { COMPANY_INFO } from "@/constants";
import { TOUR_TYPE_MARKER, isBuiltInTourType, isTourType, slugify, tourTypeLabel } from "@/lib/tourTypes";
import type { Category } from "@/types/category";

interface FormState {
  title: string;
  slug: string;
  description: string;
  isActive: boolean;
}

const emptyForm = (): FormState => ({ title: "", slug: "", description: "", isActive: true });

/**
 * Admin page for tour types (the "Type" choices on a package). They are stored as destination
 * categories, so each has a public browse page at /<slug> like every other category.
 */
export default function TourTypesPage() {
  const noun = "Tour Category";
  const canEdit = usePermission("update:category");
  const canDelete = usePermission("delete:category");
  const qc = useQueryClient();

  const [target, setTarget] = useState<Category | null | undefined>(undefined); // undefined = closed, null = new
  const [form, setForm] = useState<FormState>(emptyForm());
  const [slugTouched, setSlugTouched] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = `Tour Categories | ${COMPANY_INFO.name} Admin`;
  }, []);

  const { data: typesData } = useCategoryTypes({ perPage: 100 });
  const destinationTypeId = (typesData?.data.items ?? []).find((t) => t.key === "destination")?.id;

  const { data, isLoading, isError, isFetching, refetch } = useCategories({ typeId: destinationTypeId, perPage: 200 });
  const all = useMemo(() => data?.data.items ?? [], [data]);
  const tourTypes = useMemo(() => all.filter(isTourType), [all]);
  const rows = tourTypes;

  const create = useCreateCategory();
  const update = useSafeMutation({
    mutationFn: (v: { id: string; body: Parameters<typeof categoryService.update>[1] }) => categoryService.update(v.id, v.body),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.categories.all }),
  });
  const remove = useDeleteCategory();

  const open = (row: Category | null) => {
    setError(null);
    setForm(
      row
        ? { title: row.title, slug: row.slug ?? "", description: row.description ?? "", isActive: row.isActive }
        : emptyForm(),
    );
    setSlugTouched(!!row);
    setTarget(row);
  };

  const close = () => setTarget(undefined);

  const submit = () => {
    setError(null);
    if (!form.title.trim()) return setError("Title is required.");
    if (!form.slug.trim()) return setError("Slug is required.");
    const onError = (err: unknown) => setError(getErrorMessage(err));

    if (target) {
      update.mutate(
        {
          id: target.id,
          body: {
            title: form.title.trim(),
            slug: form.slug.trim(),
            description: form.description,
            isActive: form.isActive,
          },
        },
        { onSuccess: close, onError },
      );
    } else {
      if (!destinationTypeId) return setError("The 'destination' category type was not found.");
      create.mutate(
        {
          title: form.title.trim(),
          slug: form.slug.trim(),
          description: form.description || undefined,
          isActive: form.isActive,
          typeId: destinationTypeId,
          extraField1: TOUR_TYPE_MARKER,
        },
        { onSuccess: close, onError },
      );
    }
  };

  // The Tours / Trekking / Expedition categories are fixed, so the row's edit and delete buttons are hidden.
  // Set to true to bring them back.
  const SHOW_ROW_ACTIONS = false;

  const allColumns: DataTableColumn<Category>[] = [
    { key: "title", header: noun, render: (c) => tourTypeLabel(c) },
    { key: "slug", header: "Slug", render: (c) => c.slug ?? "—" },
    { key: "packages", header: "Packages", render: (c) => String(c.packageCount ?? 0) },
    {
      key: "isActive",
      header: "Status",
      render: (c) => <Badge label={c.isActive ? "Active" : "Inactive"} variant={c.isActive ? "green" : "gray"} />,
    },
    {
      key: "actions",
      header: "Actions",
      render: (c) => (
        <TableActions
          onEdit={canEdit ? () => open(c) : undefined}
          // Built-in tour types back the public navigation, so they can be edited but not deleted here.
          onDelete={canDelete && !isBuiltInTourType(c) ? () => setDeleteTarget(c) : undefined}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      ),
    },
  ];
  const columns = allColumns.filter((column) => SHOW_ROW_ACTIONS || column.key !== "actions");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tour Categories"
        action={<RefreshButton isFetching={isFetching} onRefresh={refetch} />}
      />

      {isError && <Alert variant="error" message={"Failed to load tour categories."} />}
      {error && target === undefined && <Alert variant="error" message={error} onClose={() => setError(null)} />}

      <PageCard padding="sm">
        <DataTable columns={columns} data={rows} isLoading={isLoading} emptyMessage={"No tour categories yet."} />
      </PageCard>

      <Drawer
        isOpen={target !== undefined}
        onClose={close}
        title={target ? `Edit ${noun}` : `New ${noun}`}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button onClick={submit} isLoading={create.isPending || update.isPending}>
              {target ? "Save Changes" : `Create ${noun}`}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {error && <Alert variant="error" message={error} onClose={() => setError(null)} />}
          <Input
            label="Tour category name"
            required
            value={form.title}
            onChange={(e) => {
              const title = e.target.value;
              setForm((f) => ({ ...f, title, ...(slugTouched ? {} : { slug: slugify(title) }) }));
            }}
          />
          <Input
            label="Slug"
            required
            hint={`Public page: /${form.slug || "<slug>"}`}
            value={form.slug}
            onChange={(e) => {
              setSlugTouched(true);
              setForm((f) => ({ ...f, slug: e.target.value }));
            }}
          />
          <Textarea label="Description" rows={4} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          <Checkbox label="Active" checked={form.isActive} onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))} />
        </div>
      </Drawer>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title={`Delete ${noun}`}
        message={`Delete "${deleteTarget?.title}"? It will be moved to Trash and can be restored from Categories.`}
        onConfirm={() =>
          deleteTarget &&
          remove.mutate(deleteTarget.id, {
            onSuccess: () => setDeleteTarget(null),
            onError: (err) => {
              setError(getErrorMessage(err));
              setDeleteTarget(null);
            },
          })
        }
        onCancel={() => setDeleteTarget(null)}
        isLoading={remove.isPending}
      />
    </div>
  );
}
