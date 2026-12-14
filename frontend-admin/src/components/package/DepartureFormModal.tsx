import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Select } from "@/components/ui/Select";
import {
  DEPARTURE_STATUS_OPTIONS,
  departureRange,
} from "@/constants/departures";
import { toNumber } from "@/lib/decimal";
import type { Departure } from "@/types/departure";

/** Always fully populated on submit (the schema requires these fields for both create and edit). */
export interface DepartureFormSubmitValues {
  departureDate: string;
  departureCost: number;
  departureStatus: string;
  departureNote?: string;
  isLastMinute: boolean;
}

const schema = z.object({
  departureDate: z.string().min(1, "Date is required"),
  departureCost: z.number().min(0, "Cost is required"),
  departureStatus: z.string().min(1, "Status is required"),
  departureNote: z.string().optional(),
  isLastMinute: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

interface DepartureFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  departure?: Departure | null;
  onSubmit: (data: DepartureFormSubmitValues) => void;
  isLoading: boolean;
  /** Trip length, to preview the end date the website will show. */
  durationDays: number;
}

export function DepartureFormModal({
  isOpen,
  onClose,
  departure,
  onSubmit,
  isLoading,
  durationDays,
}: DepartureFormModalProps) {
  const isEdit = !!departure;

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      departureDate: departure?.departureDate?.slice(0, 10) ?? "",
      departureCost: toNumber(departure?.departureCost) ?? 0,
      departureStatus: departure?.departureStatus ?? "Available",
      departureNote: departure?.departureNote ?? "",
      isLastMinute: departure?.isLastMinute ?? false,
    },
  });

  const date = useWatch({ control, name: "departureDate" });
  const preview = date ? departureRange(date, durationDays) : null;
  // Keep an older stored status selectable when editing.
  const current = departure?.departureStatus;
  const statusOptions =
    current &&
    !DEPARTURE_STATUS_OPTIONS.some(
      (o) => o.value.toLowerCase() === current.toLowerCase(),
    )
      ? [...DEPARTURE_STATUS_OPTIONS, { value: current, label: current }]
      : DEPARTURE_STATUS_OPTIONS;

  const submit = (values: FormValues) => {
    onSubmit({
      departureDate: values.departureDate,
      departureCost: values.departureCost,
      departureStatus: values.departureStatus,
      departureNote: values.departureNote || undefined,
      isLastMinute: values.isLastMinute,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? "Edit Departure" : "New Departure"}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(submit)} isLoading={isLoading}>
            {isEdit ? "Save Changes" : "Add Departure"}
          </Button>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit(submit)}>
        <Input
          label="Start date"
          type="date"
          required
          error={errors.departureDate?.message}
          {...register("departureDate")}
        />
        {preview && (
          <p className="-mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Shows on the website as <b>{preview.days}</b> · {preview.dates} (
            {durationDays}-day trip)
          </p>
        )}
        <Input
          label="Price per person (US$)"
          type="number"
          step="0.01"
          required
          error={errors.departureCost?.message}
          {...register("departureCost", { valueAsNumber: true })}
        />
        <Select
          label="Status"
          required
          options={statusOptions}
          error={errors.departureStatus?.message}
          {...register("departureStatus")}
        />
        <Checkbox
          label="Show in Last Minute Trip Deals"
          {...register("isLastMinute")}
        />
        <Textarea
          label="Note"
          rows={2}
          error={errors.departureNote?.message}
          {...register("departureNote")}
        />
      </form>
    </Modal>
  );
}
