import { useState } from "react";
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
import type { Category } from "@/types/category";

interface DestinationDrawerProps {
  /** null creates a new destination. */
  destination: Category | null;
  typeId: string;
  onClose: () => void;
}

/** Create / edit one destination. Mount it only while open, so the fields start from `destination`. */
export function DestinationDrawer({ destination, typeId, onClose }: DestinationDrawerProps) {
  const [title, setTitle] = useState(destination?.title ?? "");
  const [description, setDescription] = useState(destination?.description ?? "");
  const [isActive, setIsActive] = useState(destination?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const qc = useQueryClient();

  const save = useSafeMutation({
    mutationFn: () => {
      const body = { title: title.trim(), description, isActive };
      return destination ? categoryService.update(destination.id, body) : categoryService.create({ ...body, typeId });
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
        <Textarea label="Short description" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
        <Checkbox label="Show on the website" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
      </div>
    </Drawer>
  );
}
