import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { formatMoney } from "@/components/b2b/b2b-helpers";
import { downloadFile } from "@/services/b2b.service";
import { useDepartureReport } from "@/hooks/queries/useB2B";
import { getDetailedErrorMessage } from "@/lib/apiError";
import { formatDate } from "@/lib/formatDate";
import type { DepartureReportRow } from "@/types/b2b";

const iso = (d: Date) => d.toISOString().slice(0, 10);

export default function B2BDeparturesPage() {
  const [from, setFrom] = useState(() => iso(new Date()));
  const [to, setTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { data, isLoading } = useDepartureReport({ from, ...(to ? { to } : {}) });

  const columns: DataTableColumn<DepartureReportRow>[] = [
    { key: "date", header: "Departure", render: (d) => <span className="whitespace-nowrap font-medium text-gray-900">{formatDate(d.departureDate)}</span> },
    { key: "pkg", header: "Package", render: (d) => d.packageTitle },
    { key: "seats", header: "Seats", render: (d) => <span>{d.booked}{d.held > 0 ? ` + ${d.held} held` : ""} / {d.totalSeats ?? "∞"}</span> },
    { key: "b", header: "B2B bookings", render: (d) => d.b2bBookings },
    { key: "docs", header: "Pilgrims ready", render: (d) => (d.pilgrims === 0 ? <span className="text-gray-400">—</span> : <Badge label={`${d.pilgrimsReady} / ${d.pilgrims}`} variant={d.pilgrimsReady === d.pilgrims ? "green" : "orange"} size="sm" />) },
    { key: "o", header: "Outstanding", render: (d) => (Number(d.outstanding) > 0 ? <span className="font-medium text-amber-700">{formatMoney(d.outstanding, "USD")}</span> : "—") },
    { key: "m", header: "", render: (d) => <Button size="sm" variant="outline" disabled={d.pilgrims === 0} onClick={() => downloadFile(`/admin/b2b/reports/departures/${d.id}/manifest.csv`, `manifest-${d.departureDate.slice(0, 10)}.csv`).catch((e) => setError(getDetailedErrorMessage(e)))}>Manifest CSV</Button> },
  ];

  return (
    <div>
      <PageHeader title="Departures & manifests" />
      <p className="-mt-3 mb-4 text-sm text-gray-500">&ldquo;Pilgrims ready&rdquo; counts travellers whose details and required documents (passport, photo, …) are complete. The manifest lists every pilgrim for visa, permit and hotel applications.</p>
      <div className="mb-4 grid max-w-md grid-cols-2 gap-3">
        <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To (optional)" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
      </div>
      {error && <div className="mb-3"><Alert variant="error" message={error} /></div>}
      <DataTable columns={columns} data={data?.data ?? []} isLoading={isLoading} emptyMessage="No departures in this range" />
    </div>
  );
}
