import { useState } from "react";
import { useForm, useFieldArray, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Repeat } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Repeater } from "@/components/form/Repeater";
import {
  DEPARTURE_STATUS_OPTIONS,
  departureRange,
} from "@/constants/departures";
import type { CreateDeparturesBulkDto } from "@/types/departure";

const MAX_DEPARTURES = 100;

const rowSchema = z.object({
  departureDate: z.string().min(1, "Date is required"),
  departureCost: z.number().min(0, "Price is required"),
  departureStatus: z.string().min(1, "Status is required"),
  departureNote: z.string().optional(),
  isLastMinute: z.boolean(),
  totalSeats: z.string().trim().refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 100000), "Enter a whole number or leave blank"),
});

const schema = z.object({
  departures: z
    .array(rowSchema)
    .min(1, "Add at least one departure")
    .max(MAX_DEPARTURES),
});

type FormValues = z.infer<typeof schema>;
type Row = FormValues["departures"][number];

const emptyRow = (): Row => ({
  departureDate: "",
  departureCost: 0,
  departureStatus: "Available",
  departureNote: "",
  isLastMinute: false,
  totalSeats: "",
});

type Every = "week" | "2weeks" | "month" | "day";
const EVERY_OPTIONS: { value: Every; label: string }[] = [
  { value: "week", label: "Every week" },
  { value: "2weeks", label: "Every 2 weeks" },
  { value: "month", label: "Every month" },
  { value: "day", label: "Every day" },
];

/** The start dates of a repeating series, as yyyy-mm-dd. */
function repeatDates(first: string, every: Every, count: number): string[] {
  const start = new Date(`${first}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(start);
    if (every === "day") d.setUTCDate(d.getUTCDate() + i);
    if (every === "week") d.setUTCDate(d.getUTCDate() + i * 7);
    if (every === "2weeks") d.setUTCDate(d.getUTCDate() + i * 14);
    if (every === "month") d.setUTCMonth(d.getUTCMonth() + i);
    return d.toISOString().slice(0, 10);
  });
}

interface DeparturesBulkModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: Omit<CreateDeparturesBulkDto, "packageId">) => void;
  isLoading: boolean;
  /** Trip length, to show each departure's end date as the website will. */
  durationDays: number;
}

/** Add many departures at once: generate a repeating series, then adjust any row. */
export function DeparturesBulkModal({
  isOpen,
  onClose,
  onSubmit,
  isLoading,
  durationDays,
}: DeparturesBulkModalProps) {
  const [first, setFirst] = useState("");
  const [every, setEvery] = useState<Every>("week");
  const [count, setCount] = useState(8);
  const [price, setPrice] = useState(0);
  const [status, setStatus] = useState("Available");
  const [seats, setSeats] = useState("");
  const [genError, setGenError] = useState<string | null>(null);

  const {
    handleSubmit,
    register,
    control,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { departures: [emptyRow()] },
  });

  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: "departures",
  });
  const rows = useWatch({ control, name: "departures" });

  const generate = () => {
    if (!first) return setGenError("Choose the first start date.");
    if (!Number.isInteger(count) || count < 1 || count > MAX_DEPARTURES) {
      return setGenError(
        `Number of departures must be 1 to ${MAX_DEPARTURES}.`,
      );
    }
    setGenError(null);
    replace(
      repeatDates(first, every, count).map((date) => ({
        ...emptyRow(),
        departureDate: date,
        departureCost: price,
        departureStatus: status,
        totalSeats: seats.trim(),
      })),
    );
  };

  const submit = (values: FormValues) => {
    onSubmit({
      departures: values.departures.map((d) => ({
        ...d,
        departureNote: d.departureNote || undefined,
        totalSeats: d.totalSeats === "" ? null : Number(d.totalSeats),
      })),
    });
  };

  const firstPreview = first ? departureRange(first, durationDays) : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Add Many Departures"
      size="xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(submit)} isLoading={isLoading}>
            Save {fields.length} Departure{fields.length === 1 ? "" : "s"}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-800">
            <Repeat className="h-4 w-4" /> Quick fill: repeat a departure
          </h3>
          <p className="mt-1 text-xs text-gray-600">
            e.g. every Tuesday from 2 March for 8 weeks. Each trip ends{" "}
            {Math.max(1, durationDays) - 1} day
            {durationDays === 2 ? "" : "s"} after it starts ({durationDays}-day
            trip).
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-6">
            <Input
              label="First start date"
              type="date"
              value={first}
              onChange={(e) => setFirst(e.target.value)}
            />
            <Select
              label="Repeat"
              options={EVERY_OPTIONS}
              value={every}
              onChange={(e) => setEvery(e.target.value as Every)}
            />
            <Input
              label="How many"
              type="number"
              min={1}
              max={MAX_DEPARTURES}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
            />
            <Input
              label="Price (US$)"
              type="number"
              min={0}
              step="0.01"
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
            />
            <Select
              label="Status"
              options={DEPARTURE_STATUS_OPTIONS}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            />
            <Input
              label="Seats (B2B)"
              type="number"
              min={0}
              step={1}
              placeholder="No limit"
              value={seats}
              onChange={(e) => setSeats(e.target.value)}
            />
          </div>
          {firstPreview && (
            <p className="mt-2 text-xs text-amber-900">
              First departure: <b>{firstPreview.days}</b> · {firstPreview.dates}
            </p>
          )}
          {genError && <p className="mt-2 text-xs text-red-600">{genError}</p>}
          <Button className="mt-3" size="sm" onClick={generate}>
            Fill the list below
          </Button>
        </section>

        <form onSubmit={handleSubmit(submit)}>
          <Repeater
            label="Departures to save (change any row before saving)"
            fields={fields}
            onAdd={() => append(emptyRow())}
            onRemove={remove}
            minRows={1}
            renderRow={(_field, index) => {
              const date = rows?.[index]?.departureDate;
              const range = date ? departureRange(date, durationDays) : null;
              return (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                    <Input
                      label="Start date"
                      type="date"
                      required
                      {...register(`departures.${index}.departureDate`)}
                      error={errors.departures?.[index]?.departureDate?.message}
                    />
                    <Input
                      label="Price (US$)"
                      type="number"
                      step="0.01"
                      required
                      {...register(`departures.${index}.departureCost`, {
                        valueAsNumber: true,
                      })}
                      error={errors.departures?.[index]?.departureCost?.message}
                    />
                    <Select
                      label="Status"
                      required
                      options={DEPARTURE_STATUS_OPTIONS}
                      {...register(`departures.${index}.departureStatus`)}
                      error={
                        errors.departures?.[index]?.departureStatus?.message
                      }
                    />
                    <Input
                      label="Seats (B2B)"
                      type="number"
                      min={0}
                      step={1}
                      placeholder="No limit"
                      {...register(`departures.${index}.totalSeats`)}
                      error={errors.departures?.[index]?.totalSeats?.message}
                    />
                    <Input
                      label="Note (optional)"
                      {...register(`departures.${index}.departureNote`)}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-gray-500">
                      {range ? (
                        <>
                          On the website:{" "}
                          <b className="text-gray-700">{range.days}</b> ·{" "}
                          {range.dates}
                        </>
                      ) : (
                        "Choose a start date"
                      )}
                    </span>
                    <Checkbox
                      label="Last minute deal"
                      {...register(`departures.${index}.isLastMinute`)}
                    />
                  </div>
                </div>
              );
            }}
          />
          {errors.departures?.message && (
            <p className="mt-2 text-xs text-red-600">
              {errors.departures.message}
            </p>
          )}
        </form>
      </div>
    </Modal>
  );
}
