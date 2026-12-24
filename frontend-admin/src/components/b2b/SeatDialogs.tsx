import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { PageModal as Modal } from "@/components/ui/PageModal";
import { Select } from "@/components/ui/Select";
import { AdminButton } from "@/components/b2b/admin-kit";
import { LoadingBlock } from "@/components/b2b/ops-ui";
import { daysUntil, formatDay } from "@/components/b2b/b2b-helpers";
import { useB2BAction, useDepartureById, usePackageDepartures, usePackageOptions, usePartnerOptions } from "@/hooks/queries/useB2BOps";
import { b2bInventoryOps, type AllotmentInput } from "@/services/b2b-ops.service";
import { getDetailedErrorMessage, getErrorMessage } from "@/lib/apiError";
import type { AdminAllotment } from "@/types/b2b";
import type { Departure } from "@/types/departure";

const MAX_HOURS = 2160;
/** A whole number between 0 and `max`, or null. */
const whole = (v: string, max: number): number | null => (/^\d+$/.test(v.trim()) && Number(v) <= max ? Number(v) : null);

const Footer = ({ onClose, onSave, saving, label }: { onClose: () => void; onSave: () => void; saving: boolean; label: string }) => (
  <div className="flex justify-end gap-2"><AdminButton variant="secondary" onClick={onClose} disabled={saving}>Cancel</AdminButton><AdminButton onClick={onSave} isLoading={saving}>{label}</AdminButton></div>
);

/** Seat limit and booking cut-off of one departure. */
export function CapacityDialog({ departureId, title, onClose }: { departureId: string; title: string; onClose: () => void }) {
  const { data, error } = useDepartureById(departureId);
  if (data) return <CapacityForm departure={data} title={title} onClose={onClose} />;
  return (
    <Modal isOpen onClose={onClose} title="Edit seats" size="sm">
      {error ? <Alert variant="error" message={getErrorMessage(error, "This departure could not be loaded.")} /> : <LoadingBlock label="Loading departure" />}
    </Modal>
  );
}

function CapacityForm({ departure, title, onClose }: { departure: Departure; title: string; onClose: () => void }) {
  const booked = departure.bookedSeats ?? 0;
  const save = useB2BAction((body: { totalSeats: number | null; cutoffHours: number }) => b2bInventoryOps.setCapacity(departure.id, body));
  const [seats, setSeats] = useState(departure.totalSeats?.toString() ?? "");
  const [cutoff, setCutoff] = useState(String(departure.cutoffHours ?? 0));
  const [errors, setErrors] = useState<{ seats?: string; cutoff?: string }>({});
  const submit = () => {
    const totalSeats = seats.trim() === "" ? null : whole(seats, 100_000);
    const cutoffHours = whole(cutoff, MAX_HOURS);
    const e: typeof errors = {};
    if (seats.trim() !== "" && totalSeats === null) e.seats = "Enter a whole number, or leave this blank for no limit.";
    else if (totalSeats !== null && totalSeats < booked) e.seats = `${booked} ${booked === 1 ? "seat is" : "seats are"} already booked.`;
    if (cutoffHours === null) e.cutoff = `Enter whole hours from 0 to ${MAX_HOURS}.`;
    setErrors(e);
    if (Object.keys(e).length || cutoffHours === null) return;
    save.mutate({ totalSeats, cutoffHours }, { onSuccess: onClose });
  };
  return (
    <Modal isOpen onClose={() => { if (!save.isPending) onClose(); }} title="Edit seats" size="sm" footer={<Footer onClose={onClose} onSave={submit} saving={save.isPending} label="Save seats" />}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600"><span className="font-medium text-slate-900">{title}</span> · {formatDay(departure.departureDate)} · {booked} booked</p>
        {save.error && <Alert variant="error" message={getDetailedErrorMessage(save.error)} />}
        <Input label="Total seats" inputMode="numeric" value={seats} error={errors.seats} onChange={(e) => setSeats(e.target.value)} hint="Leave blank for no limit. It can't go below seats already booked or held by allotments." />
        <Input label="Stop bookings (hours before departure)" inputMode="numeric" value={cutoff} error={errors.cutoff} onChange={(e) => setCutoff(e.target.value)} hint="0 keeps bookings open until the day before departure." />
      </div>
    </Modal>
  );
}

/** Creates an allotment, or edits one (its agency and departure are then fixed). */
export function AllotmentDialog({ allotment, onClose }: { allotment?: AdminAllotment; onClose: () => void }) {
  const save = useB2BAction((body: AllotmentInput) => b2bInventoryOps.saveAllotment(body));
  const partners = usePartnerOptions(!allotment);
  const packages = usePackageOptions(!allotment);
  const [partnerId, setPartnerId] = useState(allotment?.partnerId ?? "");
  const [packageId, setPackageId] = useState(allotment?.departure.package.id ?? "");
  const [departureId, setDepartureId] = useState(allotment?.departureId ?? "");
  const [seats, setSeats] = useState(String(allotment?.allocatedSeats ?? ""));
  const [release, setRelease] = useState(String(allotment?.releaseBeforeHours ?? 72));
  const [isActive, setIsActive] = useState(allotment?.isActive ?? true);
  const [errors, setErrors] = useState<{ partner?: string; departure?: string; seats?: string; release?: string }>({});
  const departures = usePackageDepartures(allotment ? undefined : packageId || undefined);
  const upcoming = (departures.data ?? []).filter((d) => daysUntil(d.departureDate) >= 0);
  const lookupError = partners.error ?? packages.error ?? departures.error;

  const submit = () => {
    const allocatedSeats = whole(seats, 10_000);
    const releaseBeforeHours = whole(release, MAX_HOURS);
    const e: typeof errors = {};
    if (!partnerId) e.partner = "Choose an agency.";
    if (!departureId) e.departure = "Choose a departure.";
    if (allocatedSeats === null) e.seats = "Enter a whole number of seats.";
    else if (allotment && allocatedSeats < allotment.bookedSeats) e.seats = `${allotment.bookedSeats} of these seats are already booked.`;
    if (releaseBeforeHours === null) e.release = `Enter whole hours from 0 to ${MAX_HOURS}.`;
    setErrors(e);
    if (Object.keys(e).length || allocatedSeats === null || releaseBeforeHours === null) return;
    save.mutate({ partnerId, departureId, allocatedSeats, releaseBeforeHours, isActive }, { onSuccess: onClose });
  };

  return (
    <Modal isOpen onClose={() => { if (!save.isPending) onClose(); }} title={allotment ? "Edit allotment" : "New allotment"} size="md" footer={<Footer onClose={onClose} onSave={submit} saving={save.isPending} label={allotment ? "Save allotment" : "Create allotment"} />}>
      <div className="space-y-4">
        {save.error && <Alert variant="error" message={getDetailedErrorMessage(save.error)} />}
        {lookupError && <Alert variant="error" message={getErrorMessage(lookupError, "The choices could not be loaded.")} />}
        {allotment ? (
          <p className="text-sm text-slate-600"><span className="font-medium text-slate-900">{allotment.partner.legalName}</span> · {allotment.departure.package.title} · {formatDay(allotment.departure.departureDate)} · {allotment.bookedSeats} booked</p>
        ) : (
          <>
            <Select label="Agency" required value={partnerId} error={errors.partner} placeholder={partners.isLoading ? "Loading agencies…" : "Choose an agency"} options={(partners.data ?? []).filter((p) => p.active)} onChange={(e) => setPartnerId(e.target.value)} />
            <Select label="Package" required value={packageId} placeholder={packages.isLoading ? "Loading packages…" : "Choose a package"} options={packages.data ?? []} onChange={(e) => { setPackageId(e.target.value); setDepartureId(""); }} />
            <Select label="Departure" required value={departureId} error={errors.departure} disabled={!packageId || departures.isLoading}
              placeholder={!packageId ? "Choose a package first" : departures.isLoading ? "Loading departures…" : upcoming.length ? "Choose a departure" : "No upcoming departures"}
              options={upcoming.map((d) => ({ value: d.id, label: `${formatDay(d.departureDate)} (${d.totalSeats == null ? "no seat limit" : `${Math.max(d.totalSeats - (d.bookedSeats ?? 0), 0)} of ${d.totalSeats} seats left`})` }))} onChange={(e) => setDepartureId(e.target.value)} />
          </>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Seats held" required inputMode="numeric" value={seats} error={errors.seats} onChange={(e) => setSeats(e.target.value)} />
          <Input label="Release (hours before departure)" required inputMode="numeric" value={release} error={errors.release} onChange={(e) => setRelease(e.target.value)} hint="Unused seats are open to everyone after this." />
        </div>
        <Checkbox label="Active: hold these seats for the agency" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
      </div>
    </Modal>
  );
}
