import { useEffect, useRef, useState, type ReactNode } from "react";
import { FolderOpen, ImagePlus, Upload, X } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { mediaService } from "@/services/media.service";
import {
  useAddGalleryPhotos,
  useCreateGalleryAlbum,
} from "@/hooks/queries/useGalleryAlbums";
import { usePackagesForReorder } from "@/hooks/queries/usePackages";
import { getErrorMessage } from "@/lib/apiError";
import { toast } from "@/lib/toast";
import { getPublicUrl } from "@/lib/storage";
import { MediaLibraryMultiPicker } from "./MediaLibraryMultiPicker";
import type { Media } from "@/types/media";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_SIZE_BYTES = 60 * 1024 * 1024;

interface PendingPhoto {
  key: string;
  /** A new file to upload, or… */
  file?: File;
  /** …an image already in the media library. */
  mediaId?: string;
  /** Object URL for a file (freed later); public URL for a library image. */
  preview: string;
  title: string;
}

/** "Phewa_lake-2.jpg" → "Phewa lake 2" */
const titleFromFile = (name: string) =>
  name
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();

/** A numbered step heading, so the dialog reads as 1 → 2 → 3. */
function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-800">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-900 text-xs font-bold text-white">
          {n}
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

interface AddGalleryPhotosModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Existing gallery albums (one per package, behind the scenes). */
  categories: { value: string; label: string; packageId: string | null }[];
  /** Album picked when the dialog opens (e.g. the filter in use); its package is preselected. */
  defaultCategoryId?: string;
}

/** Upload one or more photos, each with its own title, to a package. */
export function AddGalleryPhotosModal({
  isOpen,
  onClose,
  categories,
  defaultCategoryId,
}: AddGalleryPhotosModalProps) {
  // The page mounts this only while open, so state starts fresh each time.
  const [packageId, setPackageId] = useState(
    categories.find((c) => c.value === defaultCategoryId)?.packageId ?? "",
  );
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const addPhotos = useAddGalleryPhotos();
  const createCategory = useCreateGalleryAlbum();
  const { data: allPackages = [] } = usePackagesForReorder(true);
  const packageOptions = allPackages
    .map((p) => ({ value: p.id, label: p.title }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const busy = progress !== null;

  // Free any preview URLs still held when the dialog unmounts.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(
    () => () =>
      photosRef.current.forEach(
        (p) => p.file && URL.revokeObjectURL(p.preview),
      ),
    [],
  );

  const close = () => {
    if (busy) return;
    onClose();
  };

  const pickFiles = (files: FileList | null) => {
    if (!files) return;
    setError(null);
    const accepted: PendingPhoto[] = [];
    const rejected: string[] = [];
    for (const file of Array.from(files)) {
      const key = `${file.name}-${file.size}-${file.lastModified}`;
      if (
        !ALLOWED_TYPES.includes(file.type) ||
        file.size > MAX_FILE_SIZE_BYTES
      ) {
        rejected.push(file.name);
        continue;
      }
      if (
        photos.some((p) => p.key === key) ||
        accepted.some((p) => p.key === key)
      )
        continue;
      accepted.push({
        key,
        file,
        preview: URL.createObjectURL(file),
        title: titleFromFile(file.name),
      });
    }
    if (rejected.length)
      setError(
        `Skipped (only JPG, PNG or WebP up to 60 MB): ${rejected.join(", ")}`,
      );
    setPhotos((current) => [...current, ...accepted]);
  };

  const setTitle = (key: string, title: string) =>
    setPhotos((current) =>
      current.map((p) => (p.key === key ? { ...p, title } : p)),
    );

  const removePending = (key: string) => {
    const photo = photos.find((p) => p.key === key);
    if (photo?.file) URL.revokeObjectURL(photo.preview);
    setPhotos((current) => current.filter((p) => p.key !== key));
  };

  const addFromLibrary = (media: Media[]) => {
    setLibraryOpen(false);
    const fresh = media
      .filter((m) => !photos.some((p) => p.mediaId === m.id))
      .map((m) => ({
        key: `media-${m.id}`,
        mediaId: m.id,
        preview: getPublicUrl(m.fullPath),
        title: m.caption ?? m.altText ?? titleFromFile(m.fullName),
      }));
    setPhotos((current) => [...current, ...fresh]);
  };

  const save = async () => {
    const trip = allPackages.find((p) => p.id === packageId);
    if (!trip) return setError("Choose a package for these photos.");
    if (photos.length === 0) return setError("Choose at least one photo.");
    setError(null);
    try {
      // Each package keeps one gallery album behind the scenes; reuse it or create it.
      let targetId = categories.find((c) => c.packageId === trip.id)?.value;
      const targetName = trip.title;
      if (!targetId) {
        setProgress("Preparing package gallery…");
        const created = await createCategory.mutateAsync({
          title: trip.title,
          destinationId: trip.destinationId,
          packageId: trip.id,
          isActive: true,
        });
        targetId = created.data.id;
      }

      const mediaIds: string[] = [];
      const titles: Record<string, string> = {};
      const uploads = photos.filter((p) => p.file).length;
      let uploaded = 0;
      for (const photo of photos) {
        let mediaId = photo.mediaId;
        if (photo.file) {
          uploaded += 1;
          setProgress(`Uploading photo ${uploaded} of ${uploads}…`);
          const res = await mediaService.upload(
            photo.file,
            photo.title.trim() || undefined,
            undefined,
            "gallery",
          );
          mediaId = res.data.id;
        }
        if (!mediaId) continue;
        mediaIds.push(mediaId);
        if (photo.title.trim()) titles[mediaId] = photo.title.trim();
      }
      setProgress("Saving…");
      await addPhotos.mutateAsync({ albumId: targetId, mediaIds, titles });
      toast.success(
        `${mediaIds.length} ${mediaIds.length === 1 ? "photo" : "photos"} added to ${targetName}`,
      );
      setProgress(null);
      onClose();
    } catch (err) {
      setProgress(null);
      setError(getErrorMessage(err));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title="Add Photos"
      size="xl"
      footer={
        <div className="flex items-center justify-end gap-3">
          {progress && (
            <span className="text-sm text-gray-500">{progress}</span>
          )}
          <Button variant="secondary" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button
            onClick={save}
            isLoading={busy}
            disabled={photos.length === 0}
          >
            {photos.length > 1 ? `Add ${photos.length} Photos` : "Add Photo"}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {error && (
          <Alert
            variant="error"
            message={error}
            onClose={() => setError(null)}
          />
        )}

        <Step n={1} title="Choose the photos">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ALLOWED_TYPES.join(",")}
            className="hidden"
            onChange={(e) => {
              pickFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                pickFiles(e.dataTransfer.files);
              }}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 px-4 py-7 text-center text-sm text-gray-500 transition hover:border-gray-400 hover:bg-gray-50"
            >
              <Upload className="h-7 w-7 text-gray-400" />
              <b className="text-gray-700">Upload from computer</b>
              <span className="text-xs">
                Click or drag photos here · JPG, PNG or WebP · up to 60 MB each
              </span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setLibraryOpen(true)}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 px-4 py-7 text-center text-sm text-gray-500 transition hover:border-gray-400 hover:bg-gray-50"
            >
              <FolderOpen className="h-7 w-7 text-gray-400" />
              <b className="text-gray-700">Choose from media library</b>
              <span className="text-xs">
                Use images that are already uploaded
              </span>
            </button>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-gray-500">
            <ImagePlus className="h-3.5 w-3.5" /> You can mix both and choose
            several photos at once.
          </p>
        </Step>

        {photos.length > 0 && (
          <Step
            n={2}
            title="Give each photo a short title (shown under it on the website)"
          >
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {photos.map((photo) => (
                <div
                  key={photo.key}
                  className="overflow-hidden rounded-xl border border-gray-200 bg-white"
                >
                  <div className="relative aspect-4/3 bg-gray-100">
                    <img
                      src={photo.preview}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                    {!busy && (
                      <button
                        type="button"
                        onClick={() => removePending(photo.key)}
                        aria-label="Remove this photo"
                        className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="p-2">
                    <Input
                      aria-label="Photo title"
                      placeholder="Photo title"
                      value={photo.title}
                      onChange={(e) => setTitle(photo.key, e.target.value)}
                      disabled={busy}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Step>
        )}

        <Step
          n={photos.length > 0 ? 3 : 2}
          title="Which package do they belong to?"
        >
          <div className="max-w-sm">
            <Select
              aria-label="Package"
              placeholder="Select a package"
              hint="Visitors can filter the website gallery by package."
              options={packageOptions}
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
              disabled={busy}
            />
          </div>
        </Step>
      </div>
      {libraryOpen && (
        <MediaLibraryMultiPicker
          onClose={() => setLibraryOpen(false)}
          onConfirm={addFromLibrary}
          alreadyChosen={photos.flatMap((p) => (p.mediaId ? [p.mediaId] : []))}
        />
      )}
    </Modal>
  );
}
