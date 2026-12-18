import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Drawer } from "@/components/ui/Drawer";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { TableActions } from "@/components/table/TableActions";
import { Pagination } from "@/components/table/Pagination";
import { SearchInput } from "@/components/table/SearchInput";
import { usePermission } from "@/hooks/usePermission";
import {
  useContacts,
  useMarkContactRead,
  useMarkContactUnread,
  useDeleteContact,
  useBulkDeleteContacts,
} from "@/hooks/queries/useContacts";
import { getErrorMessage } from "@/lib/apiError";
import { formatDate } from "@/lib/formatDate";
import { COMPANY_INFO } from "@/constants";
import { getInquiryType } from "@/constants/inquiryTypes";
import type { ContactMessage } from "@/types/contact";
import { parseInquiryMessage } from "@/lib/inquiryMessage";

/** Contact messages / inquiries. `/inquiries/:type` narrows the list to one kind (affiliate, feedback, …). */
export default function ContactsPage() {
  const { type } = useParams();
  // Keyed so paging, search and selection start fresh when switching between kinds.
  return <InquiriesView key={type ?? "all"} typeSlug={type} />;
}

function InquiriesView({ typeSlug }: { typeSlug?: string }) {
  const group = getInquiryType(typeSlug);
  const heading = group ? `${group.label} Inquiries` : "Inquiries";
  const canModerate = usePermission("update:contact");
  const canDelete = usePermission("delete:contact");

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [hasCost, setHasCost] = useState<"" | "true" | "false">("");
  const [viewTarget, setViewTarget] = useState<ContactMessage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContactMessage | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBulkDelete, setShowBulkDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = `${heading} | ${COMPANY_INFO.name} Admin`;
  }, [heading]);

  const { data, isLoading, isError, isFetching, refetch } = useContacts({
    page,
    perPage: 15,
    search: search || undefined,
    hasCost: hasCost === "" ? undefined : hasCost,
    types: group?.types.join(","),
  });
  const contacts = data?.data.items ?? [];
  const meta = data?.data.meta;

  const markRead = useMarkContactRead();
  const markUnread = useMarkContactUnread();
  const deleteContact = useDeleteContact();
  const bulkDeleteContacts = useBulkDeleteContacts();

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allOnPageSelected = contacts.length > 0 && contacts.every((c) => selectedIds.has(c.id));

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      if (allOnPageSelected) {
        const next = new Set(prev);
        contacts.forEach((c) => next.delete(c.id));
        return next;
      }
      const next = new Set(prev);
      contacts.forEach((c) => next.add(c.id));
      return next;
    });
  };

  const handleBulkDelete = () => {
    setError(null);
    bulkDeleteContacts.mutate(Array.from(selectedIds), {
      onSuccess: () => {
        setSelectedIds(new Set());
        setShowBulkDelete(false);
      },
      onError: (err) => {
        setError(getErrorMessage(err));
        setShowBulkDelete(false);
      },
    });
  };

  const handleView = (contact: ContactMessage) => {
    setViewTarget(contact);
    // Opening a message reads it — mirrors a typical inbox.
    if (canModerate && !contact.isRead) {
      markRead.mutate(contact.id, { onError: (err) => setError(getErrorMessage(err)) });
    }
  };

  const handleToggleRead = (contact: ContactMessage) => {
    setError(null);
    const mutation = contact.isRead ? markUnread : markRead;
    mutation.mutate(contact.id, { onError: (err) => setError(getErrorMessage(err)) });
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    setError(null);
    deleteContact.mutate(deleteTarget.id, {
      onSuccess: () => setDeleteTarget(null),
      onError: (err) => {
        setError(getErrorMessage(err));
        setDeleteTarget(null);
      },
    });
  };

  const columns: DataTableColumn<ContactMessage>[] = [
    ...(canDelete
      ? [
          {
            key: "select",
            header: (
              <Checkbox checked={allOnPageSelected} onChange={toggleSelectAll} aria-label="Select all on page" />
            ),
            render: (c: ContactMessage) => (
              <Checkbox
                checked={selectedIds.has(c.id)}
                onChange={() => toggleSelected(c.id)}
                aria-label={`Select ${c.name}`}
              />
            ),
          } satisfies DataTableColumn<ContactMessage>,
        ]
      : []),
    {
      key: "sender",
      header: "Sender",
      render: (c) => (
        <div>
          <span className={c.isRead ? "text-gray-700" : "font-semibold text-gray-900"}>{c.name}</span>
          <div className="text-xs text-gray-500">{c.email}</div>
        </div>
      ),
    },
    { key: "type", header: "Type", render: (c) => <span className="text-sm text-gray-700">{c.type}</span> },
    {
      key: "message",
      header: "Message",
      render: (c) => <span className="line-clamp-2 max-w-md text-sm text-gray-600">{c.message}</span>,
    },
    {
      key: "isRead",
      header: "Status",
      render: (c) => <Badge label={c.isRead ? "Read" : "Unread"} variant={c.isRead ? "gray" : "blue"} />,
    },
    { key: "createdAt", header: "Submitted", render: (c) => formatDate(c.createdAt) },
    {
      key: "actions",
      header: "Actions",
      render: (c) => (
        <TableActions
          onView={() => handleView(c)}
          onEdit={canModerate ? () => handleToggleRead(c) : undefined}
          onDelete={canDelete ? () => setDeleteTarget(c) : undefined}
          canEdit={canModerate}
          canDelete={canDelete}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={heading} action={<RefreshButton isFetching={isFetching} onRefresh={refetch} />} />

      {isError && <Alert variant="error" message="Failed to load contact messages." />}
      {error && <Alert variant="error" message={error} onClose={() => setError(null)} />}

      <PageCard padding="sm">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="max-w-sm flex-1">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search messages..."
            />
          </div>
          <div className="w-44">
            <Select
              options={[
                { value: "", label: "All inquiries" },
                { value: "true", label: "With cost" },
                { value: "false", label: "Without cost" },
              ]}
              value={hasCost}
              onChange={(e) => {
                setHasCost(e.target.value as "" | "true" | "false");
                setPage(1);
              }}
            />
          </div>
          {canDelete && selectedIds.size > 0 && (
            <Button variant="danger" onClick={() => setShowBulkDelete(true)}>
              Delete Selected ({selectedIds.size})
            </Button>
          )}
        </div>

        <DataTable columns={columns} data={contacts} isLoading={isLoading} emptyMessage={group ? `No ${group.label.toLowerCase()} inquiries yet.` : "No inquiries yet."} />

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

      <Drawer isOpen={!!viewTarget} onClose={() => setViewTarget(null)} title={viewTarget?.name} size="md">
        {viewTarget && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge label={viewTarget.isRead ? "Read" : "Unread"} variant={viewTarget.isRead ? "gray" : "blue"} />
              <span className="text-sm text-gray-500">{viewTarget.email}</span>
              {viewTarget.phone && <span className="text-sm text-gray-500">· {viewTarget.phone}</span>}
              <span className="text-sm text-gray-500">· {formatDate(viewTarget.createdAt)}</span>
            </div>
            <InquiryDetails message={viewTarget} />
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Delete Contact Message"
        message={`Are you sure you want to delete the message from "${deleteTarget?.name}"? This cannot be undone.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        isLoading={deleteContact.isPending}
      />

      <ConfirmDialog
        isOpen={showBulkDelete}
        title="Delete Contact Messages"
        message={`Are you sure you want to delete ${selectedIds.size} selected message${selectedIds.size === 1 ? "" : "s"}? This cannot be undone.`}
        onConfirm={handleBulkDelete}
        onCancel={() => setShowBulkDelete(false)}
        isLoading={bulkDeleteContacts.isPending}
      />
    </div>
  );
}

/** An enquiry laid out like an invoice: a details table, the other travellers, then the visitor's own message. */
function InquiryDetails({ message }: { message: ContactMessage }) {
  const { parsed, rows } = buildInquiryRows(message);
  const section = "mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase";
  return (
    <div className="space-y-5 text-sm">
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={() => downloadInquiry(message)}>
          Download invoice (PDF)
        </Button>
      </div>
      <div>
        <h4 className={section}>Inquiry details</h4>
        <table className="w-full overflow-hidden rounded-lg border border-gray-200">
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-b border-gray-200 last:border-0">
                <th className="w-2/5 border-r border-gray-200 bg-gray-50 px-3 py-2 text-left font-medium text-gray-600">{r.label}</th>
                <td className="px-3 py-2 break-words text-gray-800">{r.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {parsed.travellers.length > 0 && (
        <div>
          <h4 className={section}>Other travellers</h4>
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="w-full text-left">
              <thead className="bg-gray-50 text-xs text-gray-600">
                <tr>
                  {["#", "Name", "Country", "Phone", "Email"].map((h) => (
                    <th key={h} className="border-r border-gray-200 px-3 py-2 font-semibold last:border-r-0">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {parsed.travellers.map((t, i) => (
                  <tr key={i} className="border-t border-gray-200 text-gray-800">
                    <td className="border-r border-gray-200 px-3 py-2">{i + 2}</td>
                    <td className="border-r border-gray-200 px-3 py-2">{t.name || "—"}</td>
                    <td className="border-r border-gray-200 px-3 py-2">{t.country || "—"}</td>
                    <td className="border-r border-gray-200 px-3 py-2">{t.phone || "—"}</td>
                    <td className="px-3 py-2 break-all">{t.email || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div>
        <h4 className={section}>Message</h4>
        <div className="rounded-lg border border-gray-200 px-3 py-3 whitespace-pre-line text-gray-800">
          {parsed.text || <span className="text-gray-400">No additional message.</span>}
        </div>
      </div>
    </div>
  );
}

const PARTNER_TYPE_LABELS: Record<string, string> = {
  "partner-agency": "Travel agency / Tour operator",
  "partner-brand": "Brand / Business",
  "partner-creator": "Content creator / Influencer",
  affiliate: "Affiliate programme",
};

function esc(v: string) {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function buildInquiryRows(message: ContactMessage) {
  const parsed = parseInquiryMessage(message.message);
  const country = parsed.country || message.country || "";
  const tourType = parsed.details.some((d) => d.label === "Group departure")
    ? "Group departure"
    : parsed.details.some((d) => d.label.startsWith("Private trip"))
      ? "Private trip"
      : "";
  const partnerType = PARTNER_TYPE_LABELS[message.type];
  const rows: { label: string; value: string }[] = [
    partnerType
      ? { label: "Partnership type", value: partnerType }
      : { label: "Inquiry type", value: message.type },
    ...(message.packageId ? [{ label: "Package", value: message.packageTitle ?? message.packageId }] : []),
    ...(tourType ? [{ label: "Tour type", value: tourType }] : []),
    // Lines from the message, minus the package (already shown above).
    ...parsed.details.filter((d) => d.label !== "Package"),
    ...(message.numberOfTraveller != null ? [{ label: "Travellers", value: String(message.numberOfTraveller) }] : []),
    ...(country ? [{ label: "Country", value: country }] : []),
  ];
  return { parsed, rows };
}

/** Opens a print-ready invoice; the browser's print dialog saves it as PDF. */
function downloadInquiry(message: ContactMessage) {
  const { parsed, rows } = buildInquiryRows(message);
  const trs = rows.map((r) => `<tr><th>${esc(r.label)}</th><td>${esc(r.value)}</td></tr>`).join("");
  const travellers = parsed.travellers.length
    ? `<h3>Other travellers</h3><table class="grid"><thead><tr><th>#</th><th>Name</th><th>Country</th><th>Phone</th><th>Email</th></tr></thead><tbody>${parsed.travellers
        .map((t, i) => `<tr><td>${i + 2}</td><td>${esc(t.name)}</td><td>${esc(t.country)}</td><td>${esc(t.phone)}</td><td>${esc(t.email)}</td></tr>`)
        .join("")}</tbody></table>`
    : "";
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Inquiry - ${esc(message.name)}</title><style>
body{font-family:Arial,sans-serif;color:#222;margin:40px;font-size:13px}
h1{margin:0;font-size:22px}h3{margin:24px 0 8px;font-size:12px;text-transform:uppercase;color:#666;letter-spacing:.05em}
.head{display:flex;justify-content:space-between;border-bottom:2px solid #222;padding-bottom:12px;margin-bottom:16px}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccc;padding:7px 10px;text-align:left;vertical-align:top}
.kv th{width:35%;background:#f5f5f5}.grid thead th{background:#f5f5f5}
.msg{border:1px solid #ccc;padding:10px;white-space:pre-line}
</style></head><body>
<div class="head"><div><h1>Inquiry</h1><div>${esc(COMPANY_INFO.name)}</div></div>
<div style="text-align:right"><strong>${esc(message.name)}</strong><br>${esc(message.email)}<br>${esc(message.phone ?? "")}<br>${esc(formatDate(message.createdAt))}</div></div>
<h3>Inquiry details</h3><table class="kv"><tbody>${trs}</tbody></table>
${travellers}
<h3>Message</h3><div class="msg">${esc(parsed.text || "No additional message.")}</div>
<script>window.onload=function(){window.print()}</script></body></html>`;
  const w = window.open("", "_blank");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}
