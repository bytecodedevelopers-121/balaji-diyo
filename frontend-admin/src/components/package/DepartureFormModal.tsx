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
  /** B2B seat capacity (null = not tracked). On edit it is saved through the validated capacity endpoint. */
  totalSeats?: number | null;
}

const schema = z.object({
  departureDate: z.string().min(1, "Date is required"),
  departureCost: z.number().min(0, "Cost is required"),
  departureStatus: z.string().min(1, "Status is required"),
  departureNote: z.string().optional(),
  isLastMinute: z.boolean(),
  totalSeats: z.string().trim().refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 100000), "Enter a whole number or leave blank"),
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
      totalSeats: departure?.totalSeats == null ? "" : String(departure.totalSeats),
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
      totalSeats: values.totalSeats === "" ? null : Number(values.totalSeats),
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
        <Input
          label="Total seats (B2B)"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          placeholder="No limit"
          hint={
            isEdit
              ? `${departure?.bookedSeats ?? 0} booked. Can't go below seats booked or held for agencies. Leave blank for no limit.`
              : "Seats agencies can book. Leave blank to not track seats."
          }
          error={errors.totalSeats?.message}
          {...register("totalSeats")}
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
