"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Hides the public-site chrome (footer, floating buttons) on the partner portal, which has its own shell. */
export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/b2b" || pathname.startsWith("/b2b/")) return null;
  return <>{children}</>;
}
