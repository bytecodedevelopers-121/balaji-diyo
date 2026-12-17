import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Skeleton } from "@/components/ui/Skeleton";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pagination } from "@/components/table/Pagination";
import { SearchInput } from "@/components/table/SearchInput";
import { usePackagesForReorder } from "@/hooks/queries/usePackages";
import {
  useGalleryPhotos,
  useUpdateGalleryPhoto,
  useDeleteGalleryPhoto,
} from "@/hooks/queries/useGalleryAlbums";
import { getErrorMessage } from "@/lib/apiError";
import { toast } from "@/lib/toast";
import type { GalleryPhoto } from "@/types/gallery-album";

const PER_PAGE = 24;

/** Full-size view of a photo on top of the page, with previous / next. */
function PhotoPreview({
  photos,
  index,
  onIndexChange,
  onClose,
}: {
  photos: GalleryPhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const photo = photos[index];
  const go = useCallback(
    (step: number) =>
      onIndexChange((index + step + photos.length) % photos.length),
    [index, photos.length, onIndexChange],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [go, onClose]);

  if (!photo) return null;
  const arrow =
    "absolute top-1/2 -translate-y-1/2 rounded-full bg-white/15 p-3 text-white backdrop-blur transition hover:bg-white/30";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={photo.title || "Photo preview"}
      className="fixed inset-0 z-[100] flex flex-col bg-black/90"
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between gap-4 px-5 py-4 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="truncate font-semibold">{photo.title || "Untitled"}</p>
          <p className="text-xs text-white/60">
            {photo.albumTitle} · {index + 1} of {photos.length}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded-full p-2 hover:bg-white/15"
        >
          <X className="h-6 w-6" />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-6 sm:px-16">
        <img
          src={photo.url}
          alt={photo.title}
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
        />
        {photos.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              className={`${arrow} left-3`}
              onClick={(e) => {
                e.stopPropagation();
                go(-1);
              }}
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              className={`${arrow} right-3`}
              onClick={(e) => {
                e.stopPropagation();
                go(1);
              }}
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

interface GalleryPhotosViewProps {
  categories: { value: string; label: string }[];
  categoryId: string;
  onCategoryChange: (categoryId: string) => void;
  /** Opens the "Add Photos" dialog; omitted when the user can't add photos. */
  onAddPhotos?: () => void;
  canEdit: boolean;
  canDelete: boolean;
}

/** Every gallery photo as an image tile with its title; filter by category, preview, rename or delete. */
export function GalleryPhotosView({
  categories,
  categoryId,
  onCategoryChange,
  onAddPhotos,
  canEdit,
  canDelete,
}: GalleryPhotosViewProps) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [editing, setEditing] = useState<{
    id: string;
    title: string;
    packageId: string;
  } | null>(null);
  const { data: allPackages = [] } = usePackagesForReorder(true);
  const [deleteTarget, setDeleteTarget] = useState<GalleryPhoto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useGalleryPhotos({
    page,
    perPage: PER_PAGE,
    albumId: categoryId || undefined,
    search: search || undefined,
  });
  const photos = data?.data.items ?? [];
  const meta = data?.data.meta;

  const updatePhoto = useUpdateGalleryPhoto();
  const deletePhoto = useDeleteGalleryPhoto();
  const closePreview = useCallback(() => setPreviewIndex(null), []);

  const chooseCategory = (id: string) => {
    onCategoryChange(id);
    setPage(1);
  };

  const saveTitle = () => {
    if (!editing) return;
    setError(null);
    updatePhoto.mutate(
      {
        id: editing.id,
        title: editing.title,
        packageId: editing.packageId || undefined,
      },
      {
        onSuccess: () => {
          setEditing(null);
          toast.success("Photo saved");
        },
        onError: (err) => setError(getErrorMessage(err)),
      },
    );
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    setError(null);
    deletePhoto.mutate(deleteTarget.id, {
      onSuccess: () => {
        setDeleteTarget(null);
        toast.success("Photo deleted");
      },
      onError: (err) => {
        setError(getErrorMessage(err));
        setDeleteTarget(null);
      },
    });
  };

  const chip = (value: string, label: string) => (
    <button
      key={value || "all"}
      type="button"
      onClick={() => chooseCategory(value)}
      aria-pressed={categoryId === value}
      className={
        categoryId === value
          ? "rounded-full bg-gray-900 px-3.5 py-1.5 text-sm font-medium text-white"
          : "rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-sm text-gray-700 hover:border-gray-400"
      }
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="error" message={error} onClose={() => setError(null)} />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {chip(
          "",
          `All photos${meta && !categoryId && !search ? ` (${meta.total})` : ""}`,
        )}
        {categories.map((category) => chip(category.value, category.label))}
      </div>

      <div className="max-w-sm">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search photos by title..."
        />
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="aspect-4/3 w-full rounded-xl" />
          ))}
        </div>
      ) : photos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 py-12 text-center">
          <p className="text-sm text-gray-600">
            {search
              ? "No photos match your search."
              : categoryId
                ? "No photos in this category yet."
                : "No photos yet."}
          </p>
          {onAddPhotos && !search && (
            <button
              type="button"
              onClick={onAddPhotos}
              className="mt-4 rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-700"
            >
              + Add Photos
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {photos.map((photo, index) => {
            const isEditing = editing?.id === photo.id;
            return (
              <figure
                key={photo.id}
                className="group overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => setPreviewIndex(index)}
                  className="block aspect-4/3 w-full cursor-zoom-in overflow-hidden bg-gray-100"
                  aria-label={`View ${photo.title || "photo"} larger`}
                >
                  <img
                    src={photo.url}
                    alt={photo.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </button>
                <figcaption className="space-y-0.5 p-3">
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <input
                        autoFocus
                        value={editing.title}
                        onChange={(e) =>
                          setEditing({ ...editing, title: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveTitle();
                          if (e.key === "Escape") setEditing(null);
                        }}
                        aria-label="Photo title"
                        className="min-w-0 flex-1 rounded-md border border-gray-300 px-2 py-1 text-sm focus:border-gray-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={saveTitle}
                        disabled={updatePhoto.isPending}
                        aria-label="Save title"
                        className="rounded-md p-1 text-green-700 hover:bg-green-50"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(null)}
                        aria-label="Cancel"
                        className="rounded-md p-1 text-gray-500 hover:bg-gray-100"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <p
                      className="truncate text-sm font-semibold text-gray-900"
                      title={photo.title}
                    >
                      {photo.title || (
                        <span className="font-normal italic text-gray-400">
                          Untitled
                        </span>
                      )}
                    </p>
                  )}
                  {isEditing ? (
                    <select
                      aria-label="Package"
                      value={editing.packageId}
                      onChange={(e) =>
                        setEditing({ ...editing, packageId: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1 text-xs focus:border-gray-500 focus:outline-none"
                    >
                      <option value="">Select a package</option>
                      {allPackages.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p
                      className={
                        photo.packageTitle
                          ? "truncate text-xs text-gray-500"
                          : "truncate text-xs italic text-amber-600"
                      }
                    >
                      {photo.packageTitle
                        ? `Package: ${photo.packageTitle}`
                        : "No package yet"}
                    </p>
                  )}
                  {(canEdit || canDelete) && !isEditing && (
                    <div className="flex gap-1 pt-2">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditing({
                              id: photo.id,
                              title: photo.title,
                              packageId: photo.packageId ?? "",
                            })
                          }
                          className="flex flex-1 items-center justify-center gap-1 rounded-md border border-gray-200 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(photo)}
                          className="flex flex-1 items-center justify-center gap-1 rounded-md border border-red-100 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      )}
                    </div>
                  )}
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}

      {meta && meta.total > 0 && (
        <Pagination
          page={meta.currentPage}
          totalPages={meta.totalPages}
          total={meta.total}
          limit={meta.perPage}
          onPageChange={setPage}
          isLoading={isLoading}
        />
      )}

      {previewIndex !== null && (
        <PhotoPreview
          photos={photos}
          index={previewIndex}
          onIndexChange={setPreviewIndex}
          onClose={closePreview}
        />
      )}

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Delete Photo"
        message={`Delete “${deleteTarget?.title || "this photo"}”? It will be removed from the website. This cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        isLoading={deletePhoto.isPending}
      />
    </div>
  );
}
