import { useState } from "react";
import { Drawer } from "@/components/ui/Drawer";
import { Alert } from "@/components/ui/Alert";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import type { PlaceFormValues } from "@/types/place";

interface PlaceCreateDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: PlaceFormValues) => void;
  isLoading: boolean;
  error?: string | null;
  onDismissError?: () => void;
}

const MIN_TITLE_LENGTH = 5;

/** Quick-create for a Places picker: only the title is asked for; the rest can be filled in later on the full place page. */
export function PlaceCreateDrawer({ isOpen, onClose, onSubmit, isLoading, error, onDismissError }: PlaceCreateDrawerProps) {
  const [title, setTitle] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);

  const submit = () => {
    const placeName = title.trim();
    if (placeName.length < MIN_TITLE_LENGTH) {
      setFieldError(`Title must be at least ${MIN_TITLE_LENGTH} characters`);
      return;
    }
    setFieldError(null);
    onSubmit({ placeName });
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="New Place"
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} isLoading={isLoading}>Create Place</Button>
        </div>
      }
    >
      <div className="space-y-4">
        {error && <Alert variant="error" message={error} onClose={onDismissError} />}
        <Input
          label="Title"
          required
          value={title}
          error={fieldError ?? undefined}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
        />
      </div>
    </Drawer>
  );
}
