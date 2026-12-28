import type { MouseEvent, ReactNode } from "react";
import { SearchX } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { AdminButton, TablePager } from "@/components/b2b/admin-kit";
import { TH_CLASS } from "@/components/b2b/admin-kit-styles";
import { getErrorMessage } from "@/lib/apiError";
import { cn } from "@/utils";
import type { PaginationMeta } from "@/types/api.types";

/** Table pieces shared by every B2B list. */

export interface TableColumn { key: string; label: string; align?: "right"; className?: string }

export function TableHead({ columns }: { columns: TableColumn[] }) {
  return (
    <thead className="border-b border-slate-200 bg-slate-50/80">
      <tr>
        {columns.map((c) => (
          <th key={c.key} scope="col" className={cn(TH_CLASS, c.align === "right" && "text-right", c.className)}>
            {c.label || <span className="sr-only">Open</span>}
          </th>
        ))}
      </tr>
    </thead>
  );
}

export function SkeletonRows({ columns, rows = 8 }: { columns: TableColumn[]; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} aria-hidden>
          {columns.map((c, j) => (
            <td key={c.key} className="px-4 py-3.5">
              {j === 0 ? (
                <div className="flex items-center gap-3"><div className="h-8 w-8 animate-pulse rounded-lg bg-slate-100" /><div className="space-y-1.5"><div className="h-3.5 w-36 animate-pulse rounded bg-slate-100" /><div className="h-3 w-20 animate-pulse rounded bg-slate-100" /></div></div>
              ) : c.label ? (
                <div className={cn("h-3.5 w-20 animate-pulse rounded bg-slate-100", c.align === "right" && "ml-auto")} />
              ) : null}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function EmptyRow({ colSpan, icon, title, body, action }: { colSpan: number; icon: ReactNode; title: string; body: ReactNode; action?: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-16">
        <div className="mx-auto flex max-w-sm flex-col items-center text-center">
          <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">{icon}</span>
          <p className="text-sm font-medium text-slate-900">{title}</p>
          <p className="mt-1 text-[13px] text-slate-500">{body}</p>
          {action && <div className="mt-4">{action}</div>}
        </div>
      </td>
    </tr>
  );
}

export interface DataColumn<T> extends TableColumn { render: (row: T) => ReactNode }

interface AdminTableProps<T> {
  /** What the table lists, for screen readers. */
  label: string;
  columns: DataColumn<T>[];
  rows: T[];
  isLoading: boolean;
  isFetching?: boolean;
  error?: unknown;
  onRetry?: () => void;
  minWidth?: string;
  empty: { icon: ReactNode; title: string; body: ReactNode };
  /** Set while filters are applied: the empty state then offers to clear them. */
  onClearFilters?: () => void;
  /** Extra way to open a row with the mouse; the row must also contain a real link or button. */
  onRowClick?: (row: T) => void;
  meta?: PaginationMeta;
  noun?: [singular: string, plural: string];
  onPageChange?: (page: number) => void;
  skeletonRows?: number;
}

/** A list with every state handled: loading, refreshing, failed (with retry), empty, filtered-empty and paged. */
export function AdminTable<T extends { id: string }>({
  label, columns, rows, isLoading, isFetching = false, error, onRetry, minWidth = "min-w-[860px]", empty, onClearFilters, onRowClick, meta, noun = ["row", "rows"], onPageChange, skeletonRows,
}: AdminTableProps<T>) {
  const openRow = (e: MouseEvent, row: T) => {
    if ((e.target as HTMLElement).closest("a,button,input,select,label") || window.getSelection()?.toString()) return;
    onRowClick?.(row);
  };
  return (
    <>
      {!!error && (
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
          <div className="min-w-0 flex-1"><Alert variant="error" message={getErrorMessage(error)} /></div>
          {onRetry && <AdminButton variant="secondary" size="sm" onClick={onRetry}>Try again</AdminButton>}
        </div>
      )}
      {(!error || rows.length > 0) && (
        <div className="overflow-x-auto">
          <table aria-label={label} aria-busy={isFetching || undefined} className={cn("w-full text-left text-sm transition-opacity", minWidth, isFetching && !isLoading && "opacity-60")}>
            <TableHead columns={columns} />
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <SkeletonRows columns={columns} rows={skeletonRows} />
              ) : rows.length === 0 ? (
                <EmptyRow
                  colSpan={columns.length}
                  icon={onClearFilters ? <SearchX className="h-5 w-5" /> : empty.icon}
                  title={onClearFilters ? `No ${noun[1]} match these filters` : empty.title}
                  body={onClearFilters ? "Try another filter, or clear them to see everything." : empty.body}
                  action={onClearFilters && <AdminButton variant="secondary" size="sm" onClick={onClearFilters}>Clear filters</AdminButton>}
                />
              ) : (
                rows.map((row) => (
                  <tr key={row.id} onClick={onRowClick && ((e) => openRow(e, row))} className={cn("transition-colors hover:bg-slate-50/70", onRowClick && "cursor-pointer")}>
                    {columns.map((c) => <td key={c.key} className={cn("px-4 py-3 align-top", c.align === "right" && "whitespace-nowrap text-right", c.className)}>{c.render(row)}</td>)}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
      {meta && meta.total > 0 && onPageChange && (
        <TablePager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} noun={noun} onPageChange={onPageChange} disabled={isFetching} />
      )}
    </>
  );
}
