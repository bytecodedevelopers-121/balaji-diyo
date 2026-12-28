import type { ReactNode, SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/utils";

/** Compact native select matching the admin kit (native for keyboard + mobile behaviour). */
export function FilterSelect({ label, className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  return (
    <label className={cn("relative inline-flex shrink-0", className)}>
      <span className="sr-only">{label}</span>
      <select
        {...rest}
        className="h-9 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-8 text-[13px] font-medium text-slate-700 shadow-xs outline-none transition-colors hover:border-slate-300 focus:border-slate-400 focus:ring-4 focus:ring-slate-900/5"
      >
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    </label>
  );
}
