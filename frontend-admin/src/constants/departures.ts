/**
 * Departure statuses the website understands (see the frontend's
 * `DEPARTURE_STATUS` map in map-package-detail.ts). "Closed" shows as
 * "Sold Out" with Book Now disabled; the others show as "Available".
 */
export const DEPARTURE_STATUS_OPTIONS = [
  { value: "Available", label: "Available — open for booking" },
  { value: "Guaranteed", label: "Guaranteed — will run for sure" },
  { value: "Limited", label: "Limited — few seats left" },
  { value: "Closed", label: "Sold out — shown, but can't be booked" },
];

/** What the website shows for a stored status; null = not shown at all. */
export function websiteStatus(status: string): "Available" | "Sold Out" | null {
  const s = status.trim().toLowerCase();
  if (["available", "guaranteed", "limited", "open"].includes(s))
    return "Available";
  if (["closed", "full", "sold out"].includes(s)) return "Sold Out";
  return null;
}

const WEEKDAY = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  timeZone: "UTC",
});
const DATE = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

/** "2027-03-02" + 4 days → { days: "Tuesday - Friday", dates: "Mar 02, 2027 - Mar 05, 2027" }, as on the trip page. */
export function departureRange(startIso: string, durationDays: number) {
  const start = new Date(`${startIso.slice(0, 10)}T00:00:00Z`);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + Math.max(1, Math.round(durationDays)) - 1);
  return {
    days: `${WEEKDAY.format(start)} - ${WEEKDAY.format(end)}`,
    dates: `${DATE.format(start)} - ${DATE.format(end)}`,
  };
}
