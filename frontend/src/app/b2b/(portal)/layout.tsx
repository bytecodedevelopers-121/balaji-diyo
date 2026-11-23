import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { PortalShell } from "@/features/b2b/components/PortalShell";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/features/b2b/server/session";

/** Cheap gate: no session cookies at all → login. The API remains the real authority on every call. */
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  if (!jar.has(ACCESS_COOKIE) && !jar.has(REFRESH_COOKIE)) redirect("/b2b/login");
  return <PortalShell>{children}</PortalShell>;
}
