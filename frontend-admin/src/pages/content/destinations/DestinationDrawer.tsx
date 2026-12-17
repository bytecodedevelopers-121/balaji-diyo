import { useRef, useState } from "react";
import { Drawer } from "@/components/ui/Drawer";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Checkbox } from "@/components/ui/Checkbox";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { useSafeMutation } from "@/hooks/useSafeMutation";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { categoryService } from "@/services/category.service";
import { getErrorMessage } from "@/lib/apiError";
import { MediaPickerModal } from "@/components/media/MediaPickerModal";
import { attachmentService } from "@/services/attachment.service";
import { getPublicUrl } from "@/lib/storage";
import type { Category } from "@/types/category";
import type { Media } from "@/types/media";

interface DestinationDrawerProps {
  /** null creates a new destination. */
  destination: Category | null;
  /** Image currently used on the website when none was uploaded (e.g. a package photo). */
  fallbackImage?: string | null;
  typeId: string;
  onClose: () => void;
}

/** Create / edit one destination. Mount it only while open, so the fields start from `destination`. */
export function DestinationDrawer({ destination, fallbackImage, typeId, onClose }: DestinationDrawerProps) {
  const [title, setTitle] = useState(destination?.title ?? "");
  const [slug, setSlug] = useState(destination?.slug ?? "");
  const [description, setDescription] = useState(destination?.description ?? "");
  const [isActive, setIsActive] = useState(destination?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const qc = useQueryClient();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [newImage, setNewImage] = useState<Media | null>(null);
  // Set once a new destination is created, so retrying after a failed image upload updates it instead of creating a duplicate.
  const createdId = useRef<string | null>(null);
  const preview = newImage ? getPublicUrl(newImage.fullPath) : destination?.imageUrl ?? fallbackImage ?? null;

  const save = useSafeMutation({
    mutationFn: async () => {
      const body = { title: title.trim(), slug: slug.trim() || undefined, description, isActive };
      const existingId = destination?.id ?? createdId.current;
      const res = existingId
        ? await categoryService.update(existingId, body)
        : await categoryService.create({ ...body, typeId });
      const ownerId = existingId ?? res.data.id;
      createdId.current = ownerId;
      if (newImage) {
        await attachmentService.attach({ mediaId: newImage.id, ownerType: "category", ownerId, role: "FEATURED" });
      }
      return res;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.categories.all }),
  });

  const submit = () => {
    if (!title.trim()) return setError("Destination name is required.");
    setError(null);
    save.mutate(undefined, { onSuccess: onClose, onError: (err) => setError(getErrorMessage(err)) });
  };

  return (
    <Drawer
      isOpen
      onClose={onClose}
      title={destination ? "Edit Destination" : "New Destination"}
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} isLoading={save.isPending}>{destination ? "Save Changes" : "Create Destination"}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        {error && <Alert variant="error" message={error} onClose={() => setError(null)} />}
        <Input label="Destination name" required placeholder="e.g. Janakpur" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Input
          label="Slug"
          hint="Used in the website address, e.g. /destinations/janakpur. Leave blank to generate from the name."
          placeholder="e.g. janakpur"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
        />
        <Textarea label="Short description" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Destination image</label>
          <p className="mb-1.5 text-xs text-gray-500">Shown on the website's Destinations page. 1200 × 900 px recommended.</p>
          {preview ? (
            <img src={preview} alt="" className="mb-2 h-40 w-full max-w-xs rounded-lg border border-gray-200 object-cover" />
          ) : (
            <p className="mb-2 text-xs text-gray-400">No image selected.</p>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
            {preview ? "Change Image" : "Choose or Upload Image"}
          </Button>
        </div>
        <Checkbox label="Show on the website" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
      </div>
      <MediaPickerModal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(media: Media) => {
          setNewImage(media);
          setPickerOpen(false);
        }}
        folder="category"
      />
    </Drawer>
  );
}
