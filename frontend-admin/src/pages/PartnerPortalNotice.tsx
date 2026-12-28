import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { PATHS } from "@/constants/PATHS";
import { PARTNER_PORTAL_URL } from "@/lib/partnerPortal";
import { useAuthStore } from "@/store/auth.store";

/** Shown to a partner-agency account that signed in to the staff admin panel. */
export function PartnerPortalNotice() {
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md rounded-2xl border border-[#efe6da] bg-white p-8 text-center shadow-sm">
        <h1 className="font-display text-xl font-bold text-logo-navy-dark">Partner accounts use the partner portal</h1>
        <p className="mt-2 text-sm text-gray-600">This admin panel is for staff. Travel agencies manage bookings, payments and team in the partner portal.</p>
        <div className="mt-6 flex flex-col gap-2">
          <a href={PARTNER_PORTAL_URL} className="rounded-lg bg-logo-sun px-4 py-2 text-sm font-semibold text-logo-navy-dark hover:brightness-95">Go to the partner portal</a>
          <Button variant="outline" onClick={async () => { await logout(); navigate(PATHS.LOGIN); }}>Sign out</Button>
        </div>
      </div>
    </div>
  );
}
