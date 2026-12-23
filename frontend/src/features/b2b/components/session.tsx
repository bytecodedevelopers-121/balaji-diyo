"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { portal, toPasswordChange, useQuery } from "../lib/api";
import { Centered, Spinner } from "./ui";
import type { B2BPartnerStatus, B2BUserRole } from "../types";

export interface PortalUser {
  userId: string;
  email: string;
  /** null for internal staff signed in to the portal. */
  b2bPartnerId: string | null;
  isSuperAdmin?: boolean;
  /** `action:subject` permissions from the user's DB role (staff or agency). */
  permissions: string[];
  b2bRole: B2BUserRole | null;
  b2bPartnerStatus: B2BPartnerStatus | null;
  /** Signed in with a temporary password; the API refuses everything until it is changed. */
  mustChangePassword?: boolean;
}

const Ctx = createContext<PortalUser | null>(null);

/** Loads the signed-in agency user once; children render only when it exists (401 redirects to /b2b/login). */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { data, error } = useQuery<PortalUser>("session", () => portal.session<PortalUser>());
  const mustChange = !!data?.mustChangePassword;
  useEffect(() => { if (mustChange) toPasswordChange(); }, [mustChange]);
  if (mustChange) return <Centered><Spinner /></Centered>;
  if (data) return <Ctx.Provider value={data}>{children}</Ctx.Provider>;
  if (error) return <Centered><p className="text-sm text-red-600">{error}</p></Centered>;
  return <Centered><Spinner /></Centered>;
}

export function usePortalUser(): PortalUser {
  const u = useContext(Ctx);
  if (!u) throw new Error("usePortalUser must be used inside <SessionProvider>");
  return u;
}

export const isStaffUser = (u: PortalUser): boolean => !u.b2bPartnerId;
export const userCan = (u: PortalUser, permission: string): boolean => !!u.isSuperAdmin || u.permissions.includes(permission);
/** True when the signed-in user holds the permission (super admins hold all). */
export const useCan = (permission: string): boolean => userCan(usePortalUser(), permission);
export const useIsStaff = (): boolean => isStaffUser(usePortalUser());
export const useIsPartnerAdmin = () => useCan("read:portal_team");
export const useCanBook = () => useCan("create:portal_booking");
