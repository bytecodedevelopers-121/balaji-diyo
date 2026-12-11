import { useState } from "react";
import { Check } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { Pagination } from "@/components/table/Pagination";
import { SearchInput } from "@/components/table/SearchInput";
import { MediaCard } from "@/components/media/MediaCard";
import { useMediaList } from "@/hooks/queries/useMedia";
import type { Media } from "@/types/media";

interface MediaLibraryMultiPickerProps {
  onClose: () => void;
  /** Called with every ticked image when "Add selected" is pressed. */
  onConfirm: (media: Media[]) => void;
  /** Ids already in the upload list, shown as already chosen. */
  alreadyChosen: string[];
}

/** Media library browser where several images can be ticked at once. */
export function MediaLibraryMultiPicker({
  onClose,
  onConfirm,
  alreadyChosen,
}: MediaLibraryMultiPickerProps) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Map<string, Media>>(new Map());

  const { data, isLoading } = useMediaList({
    page,
    perPage: 24,
    search: search || undefined,
    type: "image",
  });
  const items = data?.data.items ?? [];
  const meta = data?.data.meta;

  const toggle = (media: Media) =>
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(media.id)) next.delete(media.id);
      else next.set(media.id, media);
      return next;
    });

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Choose from Media Library"
      size="xl"
      footer={
        <div className="flex items-center justify-end gap-3">
          <span className="text-sm text-gray-500">
            {selected.size} selected
          </span>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onConfirm([...selected.values()])}
            disabled={selected.size === 0}
          >
            {selected.size > 1 ? `Add ${selected.size} Photos` : "Add Photo"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-gray-600">
          Click photos to select them (click again to unselect). You can pick
          several.
        </p>
        <div className="max-w-sm">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search by file name..."
          />
        </div>

        {isLoading ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square w-full rounded-lg" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">
            No images found.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {items.map((media) => {
              const chosen = alreadyChosen.includes(media.id);
              const isSelected = selected.has(media.id);
              return (
                <div
                  key={media.id}
                  className={
                    chosen
                      ? "pointer-events-none relative opacity-40"
                      : "relative"
                  }
                >
                  <MediaCard
                    media={media}
                    selected={isSelected}
                    onClick={() => toggle(media)}
                  />
                  {(isSelected || chosen) && (
                    <span className="pointer-events-none absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white shadow">
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                </div>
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
      </div>
    </Modal>
  );
}
