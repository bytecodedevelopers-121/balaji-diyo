"use client";

import { createContext, useContext, type ReactNode } from "react";
import { portal, useQuery } from "../lib/api";
import { Centered, Spinner } from "./ui";
import type { B2BPartnerStatus, B2BUserRole } from "../types";

export interface PortalUser {
  userId: string;
  email: string;
  b2bPartnerId: string;
  b2bRole: B2BUserRole | null;
  b2bPartnerStatus: B2BPartnerStatus | null;
}

const Ctx = createContext<PortalUser | null>(null);

/** Loads the signed-in agency user once; children render only when it exists (401 redirects to /b2b/login). */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { data, error } = useQuery<PortalUser>("session", () => portal.session<PortalUser>());
  if (data) return <Ctx.Provider value={data}>{children}</Ctx.Provider>;
  if (error) return <Centered><p className="text-sm text-red-600">{error}</p></Centered>;
  return <Centered><Spinner /></Centered>;
}

export function usePortalUser(): PortalUser {
  const u = useContext(Ctx);
  if (!u) throw new Error("usePortalUser must be used inside <SessionProvider>");
  return u;
}

export const useIsPartnerAdmin = () => usePortalUser().b2bRole === "AGENCY_ADMIN";
export const useCanBook = () => { const r = usePortalUser().b2bRole; return r === "AGENCY_ADMIN" || r === "BOOKING_AGENT"; };
