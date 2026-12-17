"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * A small date picker (the browser's own one can't mark dates). Days that fall
 * inside a group departure are highlighted; past days are disabled.
 */
export function DatePicker({
  id,
  value,
  onChange,
  departures,
}: {
  id?: string;
  value: string;
  onChange: (iso: string) => void;
  departures: { startDate: string; endDate: string }[];
}) {
  const today = iso(new Date());
  const [open, setOpen] = useState(false);
  const initial = value ? new Date(`${value}T00:00:00`) : new Date();
  const [month, setMonth] = useState(new Date(initial.getFullYear(), initial.getMonth(), 1));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const isDeparture = (day: string) => departures.some((d) => day >= d.startDate && day <= d.endDate);
  const isStart = (day: string) => departures.some((d) => day === d.startDate);

  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: first.getDay() }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => iso(new Date(month.getFullYear(), month.getMonth(), i + 1))),
  ];
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const label = value
    ? new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "";

  return (
    <div ref={ref} className="relative mt-1.5">
      <button
        id={id}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between rounded-lg border border-[#d6dbe6] bg-white px-3 py-2 text-left text-[14px] shadow-sm"
      >
        <span className={label ? "text-brand-neutral-900" : "text-[#8a95aa]"}>{label || "Pick a date"}</span>
        <CalendarDays aria-hidden="true" className="size-5 text-[#7a8599]" />
      </button>

      {open ? (
        <div className="absolute z-20 mt-2 w-[264px] max-w-full rounded-lg border border-[#d6dbe6] bg-white p-2 shadow-card-strong">
          <div className="flex items-center justify-between pb-2">
            <button type="button" aria-label="Previous month" onClick={() => shift(-1)} className="p-1.5 text-brand-neutral-800">
              <ChevronLeft className="size-5" />
            </button>
            <span className="text-[13px] font-semibold text-brand-neutral-1000">
              {month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </span>
            <button type="button" aria-label="Next month" onClick={() => shift(1)} className="p-1.5 text-brand-neutral-800">
              <ChevronRight className="size-5" />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] font-medium text-brand-neutral-700">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
              <span key={d} className="py-1">{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-0.5 text-center text-[13px]">
            {cells.map((day, i) => {
              if (!day) return <span key={`e${i}`} />;
              const past = day < today;
              const selected = day === value;
              const dep = isDeparture(day);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={past}
                  title={dep ? "Group departure" : undefined}
                  onClick={() => {
                    onChange(day);
                    setOpen(false);
                  }}
                  className={`mx-auto size-8 rounded-full text-[13px] ${
                    selected
                      ? "bg-primary-500 font-bold text-white"
                      : past
                        ? "text-brand-neutral-400"
                        : dep
                          ? `bg-[#fdf3d6] font-semibold text-brand-neutral-1000 ring-1 ${isStart(day) ? "ring-[#c8962e]" : "ring-transparent"}`
                          : "text-brand-neutral-900 hover:bg-brand-neutral-100"
                  }`}
                >
                  {Number(day.slice(8))}
                </button>
              );
            })}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-brand-neutral-700">
            <span className="inline-block size-3 rounded-full bg-[#fdf3d6] ring-1 ring-[#c8962e]" /> Group departure
          </div>
          <div className="mt-1.5 flex justify-between text-[13px] text-primary-600">
            <button type="button" onClick={() => { onChange(""); setOpen(false); }}>Clear</button>
            <button type="button" onClick={() => { onChange(today); setOpen(false); }}>Today</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
