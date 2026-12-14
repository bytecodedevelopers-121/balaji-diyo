import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Checkbox } from "@/components/ui/Checkbox";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { FormSection } from "@/components/form/FormSection";
import { AttachmentField } from "@/components/media/AttachmentField";
import { AttachmentGallery } from "@/components/media/AttachmentGallery";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useCategoriesByTypeKey } from "@/hooks/useCategoriesByTypeKey";
import { usePackageOptions } from "@/hooks/queries/usePackages";
import type {
  GalleryAlbum,
  GalleryAlbumFormValues,
} from "@/types/gallery-album";

const schema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters"),
  slug: z.string().optional(),
  description: z.string().optional(),
  destinationId: z.string().min(1, "Destination is required"),
  packageId: z.string(),
  displayOrder: z.number().int().min(0),
  isFeatured: z.boolean(),
  isActive: z.boolean(),
  metaTitle: z.string().optional(),
  metaKeywords: z.string().optional(),
  metaDescription: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface GalleryAlbumFormProps {
  defaultValues?: GalleryAlbum;
  onSubmit: (data: GalleryAlbumFormValues) => void;
  isLoading: boolean;
  submitLabel: string;
}

export function GalleryAlbumForm({
  defaultValues,
  onSubmit,
  isLoading,
  submitLabel,
}: GalleryAlbumFormProps) {
  const { isOnline } = useOnlineStatus();
  const { options: destinationOptions, categoryType: destinationType } =
    useCategoriesByTypeKey("destination");
  const { data: packageOptions = [], isLoading: packagesLoading } =
    usePackageOptions();

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: defaultValues?.title ?? "",
      slug: defaultValues?.slug ?? "",
      description: defaultValues?.description ?? "",
      destinationId: defaultValues?.destinationId ?? "",
      packageId: defaultValues?.packageId ?? "",
      displayOrder: defaultValues?.displayOrder ?? 0,
      isFeatured: defaultValues?.isFeatured ?? false,
      isActive: defaultValues?.isActive ?? true,
      metaTitle: defaultValues?.meta?.metaTitle ?? "",
      metaKeywords: defaultValues?.meta?.metaKeywords ?? "",
      metaDescription: defaultValues?.meta?.metaDescription ?? "",
    },
  });

  const submit = (values: FormValues) => {
    onSubmit({
      title: values.title,
      slug: values.slug || undefined,
      description: values.description || undefined,
      destinationId: values.destinationId,
      packageId: values.packageId || null,
      displayOrder: values.displayOrder,
      isFeatured: values.isFeatured,
      isActive: values.isActive,
      metaTitle: values.metaTitle || undefined,
      metaKeywords: values.metaKeywords || undefined,
      metaDescription: values.metaDescription || undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-6">
      {!isOnline && (
        <Alert
          variant="warning"
          message="You are offline. Changes are disabled."
        />
      )}

      <fieldset disabled={!isOnline} className="space-y-6">
        <FormSection
          title="1. About this album"
          description="Albums group your photos on the website, e.g. “Pokhara” or “Everest Base Camp Trek”."
          columns={2}
        >
          <div className="sm:col-span-2">
            <Input
              label="Album name"
              placeholder="e.g. Pokhara"
              required
              error={errors.title?.message}
              {...register("title")}
            />
          </div>
          <Controller
            name="destinationId"
            control={control}
            render={({ field }) => (
              <Select
                label="Destination"
                required
                hint="Where these photos were taken."
                placeholder={
                  destinationType
                    ? "Select a destination"
                    : "Create the destination category type first"
                }
                options={destinationOptions}
                disabled={!destinationType}
                error={errors.destinationId?.message}
                {...field}
              />
            )}
          />
          <Controller
            name="packageId"
            control={control}
            render={({ field }) => (
              <Select
                label="Show on a trip page too? (optional)"
                hint="Pick a trip to also show these photos on that trip's page."
                options={[
                  {
                    value: "",
                    label: packagesLoading
                      ? "Loading trips…"
                      : "No — gallery page only",
                  },
                  ...packageOptions,
                ]}
                {...field}
              />
            )}
          />
          <div className="sm:col-span-2">
            <Textarea
              label="Short description (optional)"
              rows={2}
              error={errors.description?.message}
              {...register("description")}
            />
          </div>
          <Input
            label="Position"
            type="number"
            min={0}
            hint="Albums with a smaller number show first (0 = first)."
            error={errors.displayOrder?.message}
            {...register("displayOrder", { valueAsNumber: true })}
          />
          <div className="space-y-2 pt-6">
            <Checkbox label="Show on the website" {...register("isActive")} />
            <Checkbox
              label="Highlight this album (featured)"
              {...register("isFeatured")}
            />
          </div>
        </FormSection>

        <FormSection
          title="2. Photos"
          description="These are this album's own photos, separate from the trip's own images. Tip: you can also add photos from Gallery → “+ Add Photos”."
          columns={2}
        >
          {defaultValues?.id ? (
            <>
              <div className="sm:col-span-2">
                <AttachmentGallery
                  label="Album photos"
                  hint="Click + to upload or pick photos. Use the arrows to change their order and × to remove one."
                  ownerType="gallery-album"
                  ownerId={defaultValues.id}
                  role="GALLERY"
                />
              </div>
              <AttachmentField
                label="Cover photo (optional)"
                hint="The picture shown on the album card. If you leave it empty, the first photo is used."
                ownerType="gallery-album"
                ownerId={defaultValues.id}
                role="FEATURED"
              />
            </>
          ) : (
            <p className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-6 text-center text-sm text-gray-600 sm:col-span-2">
              Click <b>{submitLabel}</b> below first — you can add photos
              straight after.
            </p>
          )}
        </FormSection>

        <details className="group rounded-xl border border-gray-200 bg-white">
          <summary className="cursor-pointer select-none px-5 py-4 text-sm font-semibold text-gray-700">
            Advanced settings (optional) — web address and search engines
          </summary>
          <div className="grid gap-4 border-t border-gray-100 p-5 sm:grid-cols-2">
            <Input
              label="Web address (slug)"
              hint="Leave blank to create it from the album name."
              error={errors.slug?.message}
              {...register("slug")}
            />
            <Input
              label="Search engine title"
              error={errors.metaTitle?.message}
              {...register("metaTitle")}
            />
            <Input
              label="Search keywords"
              error={errors.metaKeywords?.message}
              {...register("metaKeywords")}
            />
            <div className="sm:col-span-2">
              <Textarea
                label="Search engine description"
                rows={2}
                error={errors.metaDescription?.message}
                {...register("metaDescription")}
              />
            </div>
          </div>
        </details>

        <div className="flex justify-end">
          <Button type="submit" isLoading={isLoading} disabled={!isOnline}>
            {submitLabel}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
