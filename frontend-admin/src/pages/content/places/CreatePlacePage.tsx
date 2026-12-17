import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { Alert } from "@/components/ui/Alert";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { useCreatePlace } from "@/hooks/queries/usePlaces";
import { getErrorMessage } from "@/lib/apiError";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";

const MIN_TITLE_LENGTH = 5;

/** A new place only needs a title; everything else is added later from the place's edit page. */
export default function CreatePlacePage() {
  const navigate = useNavigate();
  const createPlace = useCreatePlace();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = `Create Place | ${COMPANY_INFO.name} Admin`;
  }, []);

  const submit = () => {
    const placeName = title.trim();
    if (placeName.length < MIN_TITLE_LENGTH) {
      setError(`Title must be at least ${MIN_TITLE_LENGTH} characters`);
      return;
    }
    setError(null);
    createPlace.mutate(
      { placeName },
      {
        onSuccess: () => navigate(PATHS.PLACES),
        onError: (err) => setError(getErrorMessage(err)),
      },
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Create Place" backHref={PATHS.PLACES} />

      {error && <Alert variant="error" message={error} onClose={() => setError(null)} />}

      <PageCard>
        <form
          className="max-w-xl space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Input label="Title" required value={title} onChange={(e) => setTitle(e.target.value)} />
          <Button type="submit" isLoading={createPlace.isPending}>Create Place</Button>
        </form>
      </PageCard>
    </div>
  );
}
