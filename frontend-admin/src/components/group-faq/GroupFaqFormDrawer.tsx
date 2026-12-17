import { useState } from "react";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Drawer } from "@/components/ui/Drawer";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Checkbox } from "@/components/ui/Checkbox";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { RichTextEditor } from "@/components/form/RichTextEditor";
import { stripHtml } from "@/lib/richText";
import type { GroupFaq, CreateGroupFaqDto, UpdateGroupFaqDto } from "@/types/group-faq";

const itemSchema = z.object({
  question: z.string().min(5, "Question must be at least 5 characters"),
  answer: z.string().refine((v) => stripHtml(v).length >= 5, "Answer must be at least 5 characters"),
});

const schema = z.object({
  items: z.array(itemSchema).min(1, "Add at least one question"),
  isActive: z.boolean().optional(),
  categoryIds: z.array(z.string()).max(5, "Up to 5 categories"),
  metaTitle: z.string().optional(),
  metaKeywords: z.string().optional(),
  metaDescription: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

/** Result of creating several FAQs in one go: how many were saved before any failure. */
export interface CreateManyResult {
  created: number;
  error?: string;
}

interface GroupFaqFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  groupFaq?: GroupFaq | null;
  onSubmit: (data: CreateGroupFaqDto | UpdateGroupFaqDto) => void;
  /** When given, a new Group FAQ can hold several questions; each becomes its own FAQ. */
  onSubmitMany?: (items: CreateGroupFaqDto[]) => Promise<CreateManyResult>;
  isLoading: boolean;
  error?: string | null;
  onDismissError?: () => void;
}

export function GroupFaqFormDrawer({
  isOpen,
  onClose,
  groupFaq,
  onSubmit,
  onSubmitMany,
  isLoading,
  error,
  onDismissError,
}: GroupFaqFormDrawerProps) {
  const isEdit = !!groupFaq;
  const allowMany = !isEdit && !!onSubmitMany;
  const [manyBusy, setManyBusy] = useState(false);
  const [manyError, setManyError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      items: [{ question: groupFaq?.question ?? "", answer: groupFaq?.answer ?? "" }],
      isActive: groupFaq?.isActive ?? true,
      categoryIds: groupFaq?.categories.map((c) => c.id) ?? [],
      metaTitle: groupFaq?.meta?.metaTitle ?? "",
      metaKeywords: groupFaq?.meta?.metaKeywords ?? "",
      metaDescription: groupFaq?.meta?.metaDescription ?? "",
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const single = fields.length === 1;

  const submit = async (values: FormValues) => {
    const shared = { isActive: values.isActive, categoryIds: values.categoryIds };
    if (allowMany && values.items.length > 1) {
      // SEO fields belong to one page, so they are only sent when there is a single question.
      setManyError(null);
      setManyBusy(true);
      const result = await onSubmitMany!(values.items.map((item) => ({ ...item, ...shared })));
      setManyBusy(false);
      if (result.error) {
        // Drop the ones already saved so pressing the button again doesn't create them twice.
        for (let i = result.created - 1; i >= 0; i -= 1) remove(i);
        setManyError(result.error);
      }
      return;
    }
    const [item] = values.items;
    onSubmit({
      question: item.question,
      answer: item.answer,
      ...shared,
      metaTitle: values.metaTitle || undefined,
      metaKeywords: values.metaKeywords || undefined,
      metaDescription: values.metaDescription || undefined,
    });
  };

  const shownError = manyError ?? error;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? "Edit Group FAQ" : "New Group FAQ"}
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(submit)} isLoading={isLoading || manyBusy}>
            {isEdit ? "Save Changes" : fields.length > 1 ? `Create ${fields.length} FAQs` : "Create Group FAQ"}
          </Button>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit(submit)}>
        {shownError && (
          <Alert
            variant="error"
            message={shownError}
            onClose={() => {
              setManyError(null);
              onDismissError?.();
            }}
          />
        )}

        {fields.map((field, index) => (
          <div key={field.id} className={single ? "space-y-4" : "space-y-4 rounded-lg border border-gray-200 p-4"}>
            {!single && (
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-900">Question {index + 1}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => remove(index)}>
                  Remove
                </Button>
              </div>
            )}
            <Input
              label="Question"
              required
              error={errors.items?.[index]?.question?.message}
              {...register(`items.${index}.question`)}
            />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">
                Answer <span className="text-red-500">*</span>
              </label>
              <Controller
                name={`items.${index}.answer`}
                control={control}
                render={({ field: answer }) => (
                  <RichTextEditor value={answer.value} onChange={answer.onChange} placeholder="Write the answer…" minHeight={140} />
                )}
              />
              {errors.items?.[index]?.answer && (
                <p className="mt-1 text-xs text-red-600">{errors.items[index]?.answer?.message}</p>
              )}
            </div>
          </div>
        ))}

        {allowMany && (
          <Button type="button" variant="secondary" onClick={() => append({ question: "", answer: "" })}>
            + Add another question
          </Button>
        )}

        <Checkbox label="Active" {...register("isActive")} />

        {single && (
          <fieldset className="space-y-4 border-t border-gray-200 pt-4">
            <legend className="mb-1 text-sm font-medium text-gray-700">SEO (optional)</legend>
            <Input label="Meta Title" error={errors.metaTitle?.message} {...register("metaTitle")} />
            <Input label="Meta Keywords" error={errors.metaKeywords?.message} {...register("metaKeywords")} />
            <Textarea
              label="Meta Description"
              rows={2}
              error={errors.metaDescription?.message}
              {...register("metaDescription")}
            />
          </fieldset>
        )}
      </form>
    </Drawer>
  );
}
