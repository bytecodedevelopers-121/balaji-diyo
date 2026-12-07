"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { UserRound } from "lucide-react";
import { portal, useQuery } from "../lib/api";
import { formatDate } from "../lib/format";
import { BookingStatusBadge } from "./badges";
import { ClientEdit } from "./ClientsView";
import { useClientActions } from "./ClientActions";
import { Alert, Badge, Card, Centered, DataTable, EntityHeader, Panel, RowActions, Spinner, type Column } from "./ui";
import type { ClientDetail } from "../types";

const Field = ({ label, value }: { label: string; value?: string | null }) => <div className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-neutral-500">{label}</dt><dd className="text-right text-neutral-900">{value || "—"}</dd></div>;
const maskId = (v: string | null) => (v ? `${"•".repeat(Math.max(0, v.length - 4))}${v.slice(-4)}` : null);

export function ClientDetailView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const { data: c, error, loading, reload } = useQuery<ClientDetail>(`client:${id}`, () => portal.get(`clients/${id}`));
  const { actionsFor, dialogs } = useClientActions({ onEdit: () => setEditing(true), onChanged: (kind) => (kind === "delete" ? router.replace("/b2b/clients") : reload()) });
  if (loading) return <Centered><Spinner /></Centered>;
  if (error || !c) return <Alert variant="error">{error ?? "Client not found"}</Alert>;

  const cols: Column<ClientDetail["trips"][number]>[] = [
    { key: "ref", header: "Booking", render: (t) => <Link href={`/b2b/bookings/${t.bookingId}`} className="font-mono font-medium text-(--b2b-accent) hover:underline">{t.reference}</Link> },
    { key: "pkg", header: "Package", render: (t) => t.packageTitle ?? "—" },
    { key: "date", header: "Travel", render: (t) => formatDate(t.startDate) },
    { key: "status", header: "Status", render: (t) => (t.status ? <BookingStatusBadge status={t.status} /> : "—") },
  ];

  return (
    <div className="space-y-6">
      <EntityHeader
        title={c.fullName}
        icon={UserRound}
        pills={c.status === "ARCHIVED" ? <Badge label="Archived" color="gray" /> : <Badge label="Active" color="green" />}
        meta={<span>{c.email}</span>}
        action={<RowActions actions={actionsFor({ id: c.id, fullName: c.fullName, status: c.status, canArchive: c.canArchive })} />}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-semibold text-neutral-900">Personal details</h2>
          <dl className="divide-y divide-(--b2b-hairline)">
            <Field label="Gender" value={c.gender} /><Field label="Date of birth" value={c.dateOfBirth ? formatDate(c.dateOfBirth) : null} /><Field label="Nationality" value={c.nationality} />
            <Field label="Mobile" value={c.mobileNumber} /><Field label="Emergency contact" value={c.emergencyContact} /><Field label="Dietary" value={c.dietary} />
          </dl>
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold text-neutral-900">Identity</h2>
          <dl className="divide-y divide-(--b2b-hairline)">
            <Field label="ID type" value={c.idType?.replace(/_/g, " ").toLowerCase()} /><Field label="ID / passport" value={maskId(c.passportNo)} /><Field label="Expiry" value={c.passportExpiry ? formatDate(c.passportExpiry) : null} />
          </dl>
          {!c.canArchive && <p className="mt-3 text-xs text-neutral-500">This client is on an open booking, so archiving is unavailable until it is completed or cancelled.</p>}
        </Card>
      </div>
      <Panel title="Trips" description="Every booking this client travelled on"><DataTable columns={cols} rows={c.trips} empty="No bookings" onRowClick={(t) => router.push(`/b2b/bookings/${t.bookingId}`)} /></Panel>
      {dialogs}
      {editing && <ClientEdit id={c.id} onClose={() => setEditing(false)} onDone={reload} />}
    </div>
  );
}
