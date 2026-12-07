"use client";

import { useState, type ReactNode } from "react";
import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";
import { toast } from "@/components/ui/Toast/toast";
import { portal, useAction } from "../lib/api";
import { ConfirmDialog, type RowAction } from "./ui";
import { useCan } from "./session";

export interface ClientRef { id: string; fullName: string; status: "ACTIVE" | "ARCHIVED"; /** Known on the detail page only; the server re-checks. */ canArchive?: boolean }
type Kind = "archive" | "restore" | "delete";

const COPY: Record<Kind, { title: string; confirm: string; done: string; danger: boolean; body: (name: string) => string }> = {
  archive: { title: "Archive this client?", confirm: "Archive", done: "Client archived", danger: false, body: (n) => `${n} will be hidden from your clients list and the booking form. Past bookings are not affected, and you can restore them any time.` },
  restore: { title: "Restore this client?", confirm: "Restore", done: "Client restored", danger: false, body: (n) => `${n} will appear in your clients list again.` },
  delete: { title: "Delete permanently?", confirm: "Delete permanently", done: "Client deleted", danger: true, body: (n) => `${n} will be removed from your saved clients for good and can't be restored. Bookings they travelled on keep their records.` },
};

/** Edit / archive / restore / delete for a saved client, gated by the user's permissions. Render `dialogs` once on the page. */
export function useClientActions({ onChanged, onEdit }: { onChanged: (kind: Kind, c: ClientRef) => void; onEdit: (c: ClientRef) => void }) {
  const canEdit = useCan("create:portal_traveller");
  const canDelete = useCan("delete:portal_traveller");
  const [pending, setPending] = useState<{ kind: Kind; c: ClientRef } | null>(null);
  const act = useAction(async (kind: Kind, id: string) => {
    if (kind === "delete") await portal.send("DELETE", `clients/${id}`);
    else await portal.send("POST", `clients/${id}/${kind}`);
    return true as const;
  });

  const actionsFor = (c: ClientRef): RowAction[] => {
    const archived = c.status === "ARCHIVED";
    return [
      { label: "Edit", icon: Pencil, hidden: !canEdit || archived, onClick: () => onEdit(c) },
      { label: "Archive", icon: Archive, hidden: !canEdit || archived, disabled: c.canArchive === false, reason: "On an open booking", onClick: () => { act.clearError(); setPending({ kind: "archive", c }); } },
      { label: "Restore", icon: ArchiveRestore, hidden: !canEdit || !archived, onClick: () => { act.clearError(); setPending({ kind: "restore", c }); } },
      { label: "Delete permanently", icon: Trash2, tone: "danger", hidden: !canDelete || !archived, onClick: () => { act.clearError(); setPending({ kind: "delete", c }); } },
    ];
  };

  const dialogs: ReactNode = pending && (
    <ConfirmDialog open onClose={() => setPending(null)} title={COPY[pending.kind].title} confirmLabel={COPY[pending.kind].confirm} cancelLabel="Cancel" danger={COPY[pending.kind].danger} loading={act.pending} error={act.error}
      onConfirm={async () => { if (await act.run(pending.kind, pending.c.id)) { toast.success(COPY[pending.kind].done); const p = pending; setPending(null); onChanged(p.kind, p.c); } }}>
      <p>{COPY[pending.kind].body(pending.c.fullName)}</p>
    </ConfirmDialog>
  );
  return { actionsFor, dialogs };
}
