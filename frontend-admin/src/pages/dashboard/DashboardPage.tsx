import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageCard } from "@/components/layout/PageCard";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import {
  useDashboardBookings,
  useDashboardPackages,
  useDashboardPendingB2B,
  useDashboardUnreadContacts,
  useDashboardUpcomingDepartures,
} from "@/hooks/queries/useDashboard";
import { usePermission } from "@/hooks/usePermission";
import { formatDate } from "@/lib/formatDate";
import { COMPANY_INFO } from "@/constants";
import type { Booking } from "@/types/booking";
import type { ContactMessage } from "@/types/contact";
import type { Departure } from "@/types/departure";

function StatCard({ label, value, isLoading, to }: { label: string; value: number | undefined; isLoading: boolean; to: string }) {
  return (
    <Link to={to} className="block">
      <PageCard padding="sm">
        <p className="text-sm text-gray-500">{label}</p>
        {isLoading ? <Skeleton className="mt-2 h-8 w-16" /> : <p className="mt-1 text-3xl font-semibold text-gray-900">{value ?? 0}</p>}
      </PageCard>
    </Link>
  );
}

function Panel({ title, to, children }: { title: string; to: string; children: React.ReactNode }) {
  return (
    <PageCard padding="sm">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-800">{title}</h3>
        <Link to={to} className="text-sm font-medium text-blue-700 hover:underline">View all</Link>
      </div>
      {children}
    </PageCard>
  );
}

const bookingColumns: DataTableColumn<Booking>[] = [
  { key: "code", header: "Booking", render: (r) => `#${r.bookingNumber}` },
  { key: "name", header: "Customer", render: (r) => r.fullName },
  { key: "package", header: "Package", render: (r) => r.package?.title ?? "—" },
  { key: "start", header: "Trip date", render: (r) => formatDate(r.startDate) },
  { key: "pax", header: "Travellers", render: (r) => r.numberOfTraveller },
];

const contactColumns: DataTableColumn<ContactMessage>[] = [
  { key: "name", header: "Name", render: (r) => r.name },
  { key: "email", header: "Email", render: (r) => <span className="text-gray-500">{r.email}</span> },
  { key: "type", header: "Type", render: (r) => r.type },
  { key: "date", header: "Received", render: (r) => formatDate(r.createdAt) },
];

const departureColumns: DataTableColumn<Departure>[] = [
  { key: "package", header: "Package", render: (r) => r.package?.title ?? "—" },
  { key: "date", header: "Departure", render: (r) => formatDate(r.departureDate) },
  {
    key: "seats",
    header: "Seats booked",
    render: (r) => (r.totalSeats == null ? "—" : `${r.bookedSeats ?? 0} / ${r.totalSeats}`),
  },
  { key: "status", header: "Status", render: (r) => r.departureStatus },
];

export default function DashboardPage() {
  const qc = useQueryClient();
  const canTravel = usePermission("read:travel");
  const canBookings = usePermission("read:booking");
  const canContacts = usePermission("read:contact");
  const canB2B = usePermission("read:b2b_booking");

  const packages = useDashboardPackages(canTravel);
  const bookings = useDashboardBookings(canBookings);
  const contacts = useDashboardUnreadContacts(canContacts);
  const departures = useDashboardUpcomingDepartures(canTravel);
  const b2b = useDashboardPendingB2B(canB2B);
  const isFetching = [packages, bookings, contacts, departures, b2b].some((q) => q.isFetching);

  useEffect(() => {
    document.title = `Dashboard | ${COMPANY_INFO.name} Admin`;
  }, []);

  return (
    <div className="space-y-6" aria-busy={isFetching}>
      <PageHeader
        title="Dashboard"
        action={<RefreshButton isFetching={isFetching} onRefresh={() => qc.invalidateQueries({ queryKey: ["dashboard"] })} />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {canTravel && <StatCard label="Packages" value={packages.data?.data.meta.total} isLoading={packages.isLoading} to="/packages" />}
        {canBookings && <StatCard label="Bookings" value={bookings.data?.data.meta.total} isLoading={bookings.isLoading} to="/bookings" />}
        {canContacts && <StatCard label="Unread enquiries" value={contacts.data?.data.meta.total} isLoading={contacts.isLoading} to="/contacts" />}
        {canB2B && <StatCard label="B2B bookings to approve" value={b2b.data?.data.meta.total} isLoading={b2b.isLoading} to="/b2b/bookings" />}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {canBookings && (
          <Panel title="Recent bookings" to="/bookings">
            <DataTable columns={bookingColumns} data={bookings.data?.data.items ?? []} isLoading={bookings.isLoading} emptyMessage={bookings.isError ? "Could not load bookings." : "No bookings yet."} />
          </Panel>
        )}
        {canContacts && (
          <Panel title="Unread enquiries" to="/contacts">
            <DataTable columns={contactColumns} data={contacts.data?.data.items ?? []} isLoading={contacts.isLoading} emptyMessage={contacts.isError ? "Could not load enquiries." : "No unread enquiries."} />
          </Panel>
        )}
      </div>

      {canTravel && (
        <Panel title="Upcoming departures" to="/packages">
          <DataTable columns={departureColumns} data={departures.data?.data.items ?? []} isLoading={departures.isLoading} emptyMessage={departures.isError ? "Could not load departures." : "No upcoming departures."} />
        </Panel>
      )}
    </div>
  );
}
