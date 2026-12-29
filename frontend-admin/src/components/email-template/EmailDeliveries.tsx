import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { Select } from "@/components/ui/Select";
import { PageCard } from "@/components/layout/PageCard";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { Pagination } from "@/components/table/Pagination";
import { usePermission } from "@/hooks/usePermission";
import { useEmailDeliveries, useRetryEmailDelivery } from "@/hooks/queries/useEmailTemplates";
import { getErrorMessage } from "@/lib/apiError";
import type { EmailDelivery, EmailDeliveryStatus } from "@/types/email-template";

const STATUS: Record<EmailDeliveryStatus, { label: string; variant: BadgeVariant }> = {
  PENDING: { label: "Waiting", variant: "yellow" },
  SENT: { label: "Sent", variant: "green" },
  FAILED: { label: "Failed", variant: "red" },
};

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

export function EmailDeliveries({ names }: { names: Record<string, string> }) {
  const canUpdate = usePermission("update:email_template");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"" | EmailDeliveryStatus>("");
  const { data, isLoading, isError, isFetching, refetch } = useEmailDeliveries({ page, perPage: 15, status: status || undefined });
  const retry = useRetryEmailDelivery();
  const meta = data?.data.meta;

  const columns: DataTableColumn<EmailDelivery>[] = [
    { key: "createdAt", header: "Queued", render: (d) => <span className="whitespace-nowrap">{when(d.createdAt)}</span> },
    {
      key: "email",
      header: "Email",
      render: (d) => (
        <div>
          <p className="text-gray-900">{d.subject ?? names[d.templateKey] ?? d.templateKey}</p>
          <p className="text-xs text-gray-500">{d.recipient}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (d) => (
        <div className="space-y-1">
          <Badge label={STATUS[d.status].label} variant={STATUS[d.status].variant} size="sm" />
          {d.sentAt && <p className="text-xs text-gray-500">{when(d.sentAt)}</p>}
          {d.status === "PENDING" && d.attemptCount > 0 && <p className="text-xs text-gray-500">Next try {when(d.nextAttemptAt)}</p>}
          {d.lastError && <p className="max-w-xs break-words text-xs text-red-600">{d.lastError}</p>}
        </div>
      ),
    },
    { key: "attempts", header: "Attempts", render: (d) => d.attemptCount },
    {
      key: "actions",
      header: "Actions",
      render: (d) =>
        canUpdate && d.status === "FAILED" ? (
          <Button
            size="sm"
            variant="outline"
            isLoading={retry.isPending && retry.variables === d.id}
            onClick={() => retry.mutate(d.id)}
          >
            Retry
          </Button>
        ) : null,
    },
  ];

  return (
    <PageCard padding="sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900">Delivery log</h2>
        <div className="flex items-center gap-2">
          <Select
            aria-label="Filter by status"
            options={[
              { value: "", label: "All statuses" },
              { value: "PENDING", label: "Waiting" },
              { value: "SENT", label: "Sent" },
              { value: "FAILED", label: "Failed" },
            ]}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as "" | EmailDeliveryStatus);
              setPage(1);
            }}
          />
          <RefreshButton isFetching={isFetching} onRefresh={refetch} />
        </div>
      </div>
      {isError && <Alert variant="error" message="Failed to load the delivery log." />}
      {retry.isError && <Alert variant="error" message={getErrorMessage(retry.error)} onClose={retry.reset} />}
      <DataTable columns={columns} data={data?.data.items ?? []} isLoading={isLoading} emptyMessage="No emails yet." />
      {meta && meta.total > 0 && (
        <Pagination
          page={meta.currentPage}
          totalPages={meta.totalPages}
          total={meta.total}
          limit={meta.perPage}
          onPageChange={setPage}
          isLoading={isLoading}
        />
      )}
    </PageCard>
  );
}
