"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** One series on a chart. `color` should be a hex/CSS color. */
export interface Series { key: string; label: string; color: string }

const AXIS = { fontSize: 11, fill: "#8a8a93" };
const tooltipStyle = { borderRadius: 12, border: "1px solid #e7e7ea", boxShadow: "0 4px 12px rgb(16 24 40 / 0.08)", fontSize: 12 };

function Legend({ series }: { series: Series[] }) {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500">
      {series.map((s) => <li key={s.key} className="flex items-center gap-1.5"><span aria-hidden="true" className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />{s.label}</li>)}
    </ul>
  );
}

interface BaseProps { data: Record<string, string | number>[]; xKey: string; series: Series[]; height?: number; format?: (v: number) => string }

/** Smooth multi-series area chart with a hover tooltip and legend. */
export function TrendChart({ data, xKey, series, height = 220, format = String }: BaseProps) {
  return (
    <div>
      <Legend series={series} />
      <div style={{ height }} role="img" aria-label={`Chart of ${series.map((s) => s.label).join(", ")}`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <defs>{series.map((s) => (
              <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={s.color} stopOpacity={0.18} /><stop offset="100%" stopColor={s.color} stopOpacity={0} /></linearGradient>
            ))}</defs>
            <CartesianGrid vertical={false} stroke="#eeeef0" />
            <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={false} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={(v) => format(Number(v))} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [format(Number(v)), n]} />
            {series.map((s) => <Area key={s.key} name={s.label} dataKey={s.key} type="monotone" stroke={s.color} strokeWidth={2} fill={`url(#fill-${s.key})`} />)}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Multi-series bar chart sharing TrendChart's look. */
export function BarsChart({ data, xKey, series, height = 220, format = String }: BaseProps) {
  return (
    <div>
      <Legend series={series} />
      <div style={{ height }} role="img" aria-label={`Chart of ${series.map((s) => s.label).join(", ")}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="#eeeef0" />
            <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={false} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={(v) => format(Number(v))} allowDecimals={false} />
            <Tooltip cursor={{ fill: "#f4f4f5" }} contentStyle={tooltipStyle} formatter={(v, n) => [format(Number(v)), n]} />
            {series.map((s) => <Bar key={s.key} name={s.label} dataKey={s.key} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={36} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
