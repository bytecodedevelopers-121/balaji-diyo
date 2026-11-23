import { Outlet } from "react-router-dom";
import { useAuthStore } from "@/store/auth.store";
import { PartnerPortalNotice } from "@/pages/PartnerPortalNotice";

/**
 * Staff-only shell. Travel-agency (B2B partner) accounts belong to the partner portal on the public site, not
 * this admin panel (the API refuses them on staff routes anyway), so they get a pointer there instead.
 */
export function InternalRoute() {
  const isPartner = useAuthStore((s) => !!s.user?.b2bPartnerId);
  return isPartner ? <PartnerPortalNotice /> : <Outlet />;
}
