"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { portal, useAction, useQuery } from "../lib/api";
import { isOpenBooking } from "../lib/booking-rules";
import { BookingStatusBadge } from "./badges";
import { useCan } from "./session";
import { TravellerPanel } from "./TravellerPanel";
import { Alert, Btn, Card, Centered, PageHeader, Spinner, Textarea } from "./ui";
import type { AnyB2BBooking, B2BBooking } from "../types";

/** Edit page for an open booking: pickup / extra requirements, plus each pilgrim's details and documents. Price, dates and pax go through "Request amendment" on the booking page. */
export function BookingEdit() {
  const { id } = useParams<{ id: string }>();
  const canUpdate = useCan("update:portal_booking");
  const canTravellers = useCan("create:portal_traveller");
  const { data, error, loading, reload } = useQuery<AnyB2BBooking>(`booking:${id}`, () => portal.get(`bookings/${id}`));
  const [pickup, setPickup] = useState<string | null>(null);
  const save = useAction((pickupDetails: string) => portal.send<B2BBooking>("PATCH", `bookings/${id}`, { pickupDetails }), { success: "Booking updated" });

  if (loading) return <Centered><Spinner /></Centered>;
  if (error || !data) return <Alert variant="error">{error ?? "Booking not found."}</Alert>;
  if (data.kind !== "BOOKING") return <Alert variant="warning">Custom requests can&apos;t be edited. Withdraw it and submit a new one.</Alert>;
  const b = data;
  const open = isOpenBooking(b.b2bStatus);
  const value = pickup ?? b.pickupDetails ?? "";

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${b.reference}`} back={{ href: `/b2b/bookings/${b.id}`, label: b.reference }} crumbs={[{ label: "Bookings", href: "/b2b/bookings" }, { label: b.reference, href: `/b2b/bookings/${b.id}` }, { label: "Edit" }]} action={<BookingStatusBadge status={b.b2bStatus} />} />
      {!canUpdate && <Alert variant="warning" title="View only">Your role can&apos;t edit bookings.</Alert>}
      {!open && <Alert variant="warning" title="Booking closed">This booking is {b.b2bStatus.replace(/_/g, " ").toLowerCase()} and can no longer be edited.</Alert>}
      <Card>
        <h2 className="mb-1 font-semibold text-neutral-900">Pickup &amp; special requests</h2>
        <p className="mb-3 text-xs text-neutral-500">Pickup point, flight details, dietary or room needs. To change the departure, number of travellers or price, request an amendment from the booking page.</p>
        {save.error && <div className="mb-3"><Alert variant="error">{save.error}</Alert></div>}
        <Textarea aria-label="Pickup details" rows={4} maxLength={2000} disabled={!canUpdate || !open} value={value} onChange={(e) => setPickup(e.target.value)} />
        {canUpdate && open && <div className="mt-3 flex justify-end"><Btn loading={save.pending} disabled={pickup === null || pickup === (b.pickupDetails ?? "")} onClick={async () => { if (await save.run(value.trim())) { setPickup(null); reload(); } }}>Save changes</Btn></div>}
      </Card>
      <TravellerPanel b={b} canEdit={canTravellers && open} onChanged={reload} />
    </div>
  );
}
