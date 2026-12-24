import type { LegacyRedirect } from "./legacy-routes";

/** Old staff screen (under /b2b/ops) → its page in the admin app. Specific paths come before the ones that would also match them. */
const ROUTES: [source: string, destination: string][] = [
  ["/overview", "/b2b/overview"],
  ["/booking-dashboard", "/b2b/bookings?view=travel"],
  ["/bookings/:id", "/b2b/bookings/:id"],
  ["/departures", "/b2b/departures"],
  ["/allotments/capacity/:packageId/:id", "/b2b/departures?package=:packageId"],
  ["/allotments/:path*", "/b2b/allotments"],
  ["/wallets", "/b2b/wallets"],
  ["/payment-proofs", "/b2b/payment-proofs"],
  ["/settlements/:partnerId/adjust", "/b2b/partners/:partnerId?tab=finance"],
  ["/settlements", "/b2b/settlements"],
  ["/audit-log", "/b2b/audit-log"],
  ["/:path*", "/b2b/bookings"],
];

/**
 * Staff used to work inside the partner portal at /b2b/ops; those bookmarks and emailed links now open the admin app.
 * Temporary (307) because the target depends on ADMIN_URL: a browser must not keep a wrong host for good.
 */
export function staffPortalRedirects(adminUrl: string | undefined): LegacyRedirect[] {
  const origin = adminUrl?.trim().replace(/\/+$/, "");
  if (!origin) return [{ source: "/b2b/ops/:path*", destination: "/b2b/login", permanent: false }];
  if (!/^https?:\/\/[^/]+$/.test(origin)) throw new Error(`ADMIN_URL must be an origin such as https://admin.example.com, got "${adminUrl}"`);
  return ROUTES.map(([source, destination]) => ({ source: `/b2b/ops${source}`, destination: `${origin}${destination}`, permanent: false }));
}
