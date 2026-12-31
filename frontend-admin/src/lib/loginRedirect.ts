import { PATHS } from "@/constants/PATHS";

/** The sign-in page, remembering where to go afterwards (e.g. a booking opened from an email or WhatsApp link). */
export const loginPathFor = (l: { pathname: string; search: string }): string =>
  l.pathname === PATHS.HOME ? PATHS.LOGIN : `${PATHS.LOGIN}?next=${encodeURIComponent(l.pathname + l.search)}`;

/** Where to go after signing in. Only pages of this panel are accepted, never another site. */
export function pathAfterLogin(search: string): string {
  const next = new URLSearchParams(search).get("next") ?? "";
  return /^\/(?![/\\])/.test(next) && !next.startsWith(PATHS.LOGIN) ? next : PATHS.PACKAGES;
}
