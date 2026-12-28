import { cn } from "@/utils";

/** Class strings for the B2B admin kit (see admin-kit.tsx); kept in a .ts file so they can be shared with links. */

export type AdminButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-outline";
export type AdminButtonSize = "sm" | "md" | "icon";

const VARIANT: Record<AdminButtonVariant, string> = {
  primary: "bg-slate-900 text-white shadow-xs hover:bg-slate-800 focus-visible:ring-slate-900/25",
  secondary: "border border-slate-200 bg-white text-slate-700 shadow-xs hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-slate-900/15",
  ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-slate-900/15",
  danger: "bg-red-600 text-white shadow-xs hover:bg-red-700 focus-visible:ring-red-600/30",
  "danger-outline": "border border-slate-200 bg-white text-red-600 shadow-xs hover:border-red-200 hover:bg-red-50 focus-visible:ring-red-600/20",
};

const SIZE: Record<AdminButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3 text-[13px]",
  md: "h-9 gap-2 px-3.5 text-sm",
  icon: "h-9 w-9",
};

/** Class string for a button look, so links (`<Link>` / `<a>`) can share it without nesting a <button>. */
export function adminButtonClass(variant: AdminButtonVariant = "primary", size: AdminButtonSize = "md", className?: string) {
  return cn(
    "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg font-medium transition-colors",
    "focus-visible:outline-none focus-visible:ring-4 disabled:pointer-events-none disabled:opacity-50",
    VARIANT[variant],
    SIZE[size],
    className,
  );
}

/** Light table header cell. */
export const TH_CLASS = "whitespace-nowrap px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-slate-500";

/** Search box look for the shared SearchInput (`inputClassName`). */
export const SEARCH_CLASS = "h-9 border-slate-200 bg-white text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-slate-400 focus:ring-4 focus:ring-slate-900/5";
