"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Centered, Spinner } from "./ui";
import { PartnerDashboard } from "./PartnerDashboard";
import { isStaffUser, userCan, usePortalUser } from "./session";

const STAFF_HOMES: [string, string][] = [
  ["read:b2b_finance", "/b2b/ops/overview"], ["read:b2b_booking", "/b2b/ops/bookings"], ["read:b2b_sla", "/b2b/ops/sla"],
  ["read:b2b_contract", "/b2b/ops/contracts"], ["read:b2b_allotment", "/b2b/ops/allotments"],
];

/** Agency users get their dashboard; staff land on the first operations page their role allows. */
export function HomeRouter() {
  const user = usePortalUser();
  const router = useRouter();
  const staff = isStaffUser(user);
  const home = STAFF_HOMES.find(([perm]) => userCan(user, perm))?.[1];
  useEffect(() => { if (staff && home) router.replace(home); }, [staff, home, router]);
  if (!staff) return <PartnerDashboard />;
  if (home) return <Centered><Spinner /></Centered>;
  return <p className="py-10 text-center text-sm text-neutral-600">Your role has no B2B operations access yet. Ask an administrator to assign one.</p>;
}
