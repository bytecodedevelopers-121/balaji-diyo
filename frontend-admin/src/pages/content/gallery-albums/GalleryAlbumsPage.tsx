import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { Button } from "@/components/ui/Button";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { Alert } from "@/components/ui/Alert";
import { GalleryPhotosView } from "@/components/gallery-album/GalleryPhotosView";
import { AddGalleryPhotosModal } from "@/components/gallery-album/AddGalleryPhotosModal";
import { usePermission } from "@/hooks/usePermission";
import { useGalleryAlbums } from "@/hooks/queries/useGalleryAlbums";
import { COMPANY_INFO } from "@/constants";

/**
 * Gallery: every photo on the website's Gallery page, as image tiles with titles.
 * Photos are grouped by category (stored as gallery albums behind the scenes).
 */
export default function GalleryAlbumsPage() {
  const canAdd = usePermission("update:gallery");
  const canEdit = usePermission("update:gallery");
  const canDelete = usePermission("delete:gallery");

  // ?category=<id> keeps the chosen category on refresh.
  const [params, setParams] = useSearchParams();
  const categoryId = params.get("category") ?? "";
  const setCategoryId = (id: string) =>
    setParams(
      (current) => {
        const p = new URLSearchParams(current);
        if (id) p.set("category", id);
        else p.delete("category");
        return p;
      },
      { replace: true },
    );

  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    document.title = `Gallery | ${COMPANY_INFO.name} Admin`;
  }, []);

  const { data, isError, isFetching, refetch } = useGalleryAlbums({
    page: 1,
    perPage: 100,
  });
  const categories = (data?.data.items ?? []).map((album) => ({
    value: album.id,
    label: album.title,
    packageId: album.packageId ?? null,
    photoCount: album.photoCount ?? 0,
  }));
  // Filter buttons are the packages that have photos; photos without a package stay under "All photos".
  const packageFilters = categories
    .filter((c) => c.packageId && c.photoCount > 0)
    .sort((a, b) => a.label.localeCompare(b.label));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gallery"
        action={
          <>
            <RefreshButton isFetching={isFetching} onRefresh={refetch} />
            {canAdd && (
              <Button onClick={() => setAddOpen(true)}>+ Add Photos</Button>
            )}
          </>
        }
      />

      <p className="-mt-3 text-sm text-gray-600">
        These photos show on the website's <b>Gallery</b> page. Click{" "}
        <b>+ Add Photos</b> to upload new ones, and click any photo to see it
        larger.
      </p>

      {isError && (
        <Alert variant="error" message="Failed to load the gallery." />
      )}

      <PageCard padding="sm">
        <GalleryPhotosView
          categories={packageFilters}
          categoryId={categoryId}
          onCategoryChange={setCategoryId}
          onAddPhotos={canAdd ? () => setAddOpen(true) : undefined}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      </PageCard>

      {addOpen && (
        <AddGalleryPhotosModal
          isOpen
          onClose={() => setAddOpen(false)}
          categories={categories}
          defaultCategoryId={categoryId || undefined}
        />
      )}
    </div>
  );
}
