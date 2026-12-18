"use client";

import { useEffect, useRef, useState } from "react";
import type { PackageDetail } from "../data";
import { TrendingUpIcon, DownloadIcon } from "./icons";

type Unit = "m" | "ft";

const METERS_TO_FEET = 3.28084;

/** Narrowest gap between two stops that keeps their labels readable; wider when the box has room. */
const MIN_POINT_WIDTH = 92;
const PLOT_HEIGHT = 240;
const TOP = 34;
const LEFT = 64;
const RIGHT = 36;
const BOTTOM = 130;
const CHART_HEIGHT = TOP + PLOT_HEIGHT + BOTTOM;

/**
 * "Altitude Profile" chart — rebuilt 2026-08-27 from a real design
 * reference (replacing the old plain min/max-line "Altitude Chart"
 * card): a labeled icon header, a Meter/Feet unit toggle, and one
 * point *per real itinerary leg* (not one per day — see
 * `buildAltitudeProfile` in `map-package-detail.ts` for why a day
 * with two stops, e.g. fly to Lukla then trek on to Phakding, needs
 * two points here) with the destination place name + altitude
 * labeled directly above each point, matching the reference exactly
 * — day numbers below the axis can and do repeat when consecutive
 * points share a day, same as the reference shows ("Day 2, Day 2").
 *
 * Real pixel-width points (not a squashed 0–100 viewBox) so labels
 * have room to breathe; the chart scrolls horizontally past a modest
 * point count rather than cramming everything into the container
 * width. The horizontal scrollbar is real (native, just restyled),
 * not a decorative fake progress bar.
 *
 * The label color is `brand-neutral-800` — the reference's labels
 * read as a muted brown/olive in the screenshot, but that's not a
 * real token in this theme, and guessing an arbitrary hex off a
 * screenshot isn't a real design decision. Flagged for a real design
 * review rather than invented.
 */
export function AltitudeChart({ trip, bare = false }: { trip: PackageDetail; bare?: boolean }) {
  const [unit, setUnit] = useState<Unit>("m");
  const points = trip.altitudeProfile;

  // Spread the stops across the box's real width; past that, keep a readable gap and scroll.
  const scrollRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (points.length === 0) return null;

  const gaps = Math.max(points.length - 1, 1);
  const POINT_WIDTH = Math.max(MIN_POINT_WIDTH, (boxWidth - LEFT - RIGHT) / gaps);
  const overflows = boxWidth > 0 && LEFT + RIGHT + MIN_POINT_WIDTH * gaps > boxWidth;
  const lastDay = Math.max(...points.map((point) => point.day));

  const factor = unit === "ft" ? METERS_TO_FEET : 1;
  const values = points.map((p) => p.altitudeM * factor);
  const maxDisp = Math.max(...values);
  const minDisp = Math.min(...values);
  // Fit the axis to the data: a low route (e.g. 0–300 m) must not sit under an empty 0–1,000 scale.
  // Start at 0 unless every stop is high up, where starting lower would just waste space.
  const fromZero = minDisp <= maxDisp * 0.5;
  const span = Math.max((fromZero ? maxDisp : maxDisp - minDisp), 1);
  const NICE = unit === "ft" ? [20, 50, 100, 200, 500, 1000, 2000, 5000] : [10, 20, 50, 100, 200, 500, 1000, 2000];
  const step = NICE.find((n) => span / n <= 5) ?? NICE[NICE.length - 1];
  const bottom = fromZero ? 0 : Math.max(0, Math.floor((minDisp - span * 0.1) / step) * step);
  let top = Math.ceil((maxDisp + span * 0.08) / step) * step;
  if (top <= bottom) top = bottom + step;
  const ticks: number[] = [];
  for (let v = bottom; v <= top; v += step) ticks.push(v);

  const chartWidth = LEFT + RIGHT + POINT_WIDTH * gaps;
  const baseY = TOP + PLOT_HEIGHT;
  const yOf = (disp: number) => baseY - ((disp - bottom) / (top - bottom)) * PLOT_HEIGHT;

  const coords = points.map((point, index) => ({
    x: LEFT + index * POINT_WIDTH,
    y: yOf(point.altitudeM * factor),
  }));
  const linePoints = coords.map((c) => `${c.x},${c.y}`).join(" ");

  return (
    <section className="flex min-w-0 flex-col gap-4">
      {bare ? null : (
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-500">
          <TrendingUpIcon className="size-6" />
        </span>
        <h2 className="font-poppins text-heading-2xl font-bold tracking-wide text-primary-900 uppercase">
          Altitude Profile
        </h2>
        <button
          type="button"
          className="ml-auto flex items-center gap-3 rounded-pill border border-primary-500 px-5 py-2.5 font-poppins text-body-m font-medium text-primary-500"
        >
          <DownloadIcon className="size-[18px]" />
          Download Chart
        </button>
      </div>
      )}

      <div className="min-w-0 overflow-hidden rounded-2xl border border-brand-neutral-300 bg-[#ececec] p-6">
        <div className="font-poppins text-body-m text-brand-neutral-600">
          Altitude in:{" "}
          <button
            type="button"
            onClick={() => setUnit("m")}
            className={
              unit === "m"
                ? "font-bold text-brand-neutral-1000 underline"
                : "text-brand-neutral-500 hover:text-brand-neutral-800"
            }
          >
            Meter
          </button>{" "}
          |{" "}
          <button
            type="button"
            onClick={() => setUnit("ft")}
            className={
              unit === "ft"
                ? "font-bold text-brand-neutral-1000 underline"
                : "text-brand-neutral-500 hover:text-brand-neutral-800"
            }
          >
            Feet
          </button>
        </div>

        {overflows ? (
          <p className="mt-2 font-poppins text-body-s text-brand-neutral-500">
            All {lastDay} days · scroll sideways to see the whole route →
          </p>
        ) : null}

        <div ref={scrollRef} className="mt-3 overflow-x-auto [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-primary-300 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-brand-neutral-200 [&::-webkit-scrollbar]:h-1.5">
          <svg
            viewBox={`0 0 ${chartWidth} ${CHART_HEIGHT}`}
            width={chartWidth}
            height={CHART_HEIGHT}
            style={{ maxWidth: "none", height: CHART_HEIGHT }}
            className="block"
            role="img"
            aria-label="Altitude profile across the trek, in meters, by stop"
          >
            <rect x="0" y="0" width={chartWidth} height={CHART_HEIGHT} fill="#ececec" />
            {ticks.map((v) => (
              <g key={v}>
                <line x1={LEFT} x2={chartWidth - RIGHT / 2} y1={yOf(v)} y2={yOf(v)} stroke="#d4d4d4" />
                <text x={LEFT - 10} y={yOf(v) + 4} textAnchor="end" fontSize="13" fill="#333">
                  {v.toLocaleString()}
                </text>
              </g>
            ))}
            <text
              transform={`translate(16 ${TOP + PLOT_HEIGHT / 2}) rotate(-90)`}
              textAnchor="middle"
              fontSize="13"
              fontWeight="600"
              fill="#222"
            >
              Heights In {unit === "ft" ? "Feet (ft)" : "Meters (m)"}
            </text>
            <polyline points={linePoints} fill="none" stroke="#111" strokeWidth="3" strokeLinejoin="round" />
            {coords.map((c, index) => {
              const point = points[index];
              const prev = index > 0 ? points[index - 1].altitudeM : -1;
              const below = index > 0 && point.altitudeM < prev;
              return (
                <g key={index}>
                  <circle cx={c.x} cy={c.y} r="4.5" fill="#c62828" />
                  <text x={c.x} y={below ? c.y + 20 : c.y - 10} textAnchor="middle" fontSize="13" fill="#222">
                    {Math.round(point.altitudeM * factor).toLocaleString()} {unit}
                  </text>
                  <circle cx={c.x} cy={baseY} r="4.5" fill="#c62828" />
                  <text x={c.x} y={baseY + 26} textAnchor="middle" fontSize="14" fontWeight="500" fill="#111">
                    Day {point.day || "–"}
                  </text>
                  {point.label ? (
                    <text
                      transform={`translate(${c.x + 4} ${baseY + 40}) rotate(-45)`}
                      textAnchor="end"
                      fontSize="12"
                      fill="#222"
                      style={{ transformOrigin: "0 0" }}
                    >
                      {point.label}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </section>
  );
}
