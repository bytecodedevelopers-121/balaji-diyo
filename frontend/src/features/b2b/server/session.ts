import "server-only";
import { getServerEnv } from "@/lib/env";

/**
 * Backend-for-frontend session for the partner portal.
 *
 * Tokens never reach browser JavaScript: the access token (15 min) and refresh token (7 days) live in
 * httpOnly cookies set by this app, and every portal request goes through the route handlers under
 * /b2b/api, which attach the bearer token server-side and refresh it when it expires.
 */
export const ACCESS_COOKIE = "b2b_at";
export const REFRESH_COOKIE = "b2b_rt";
const ACCESS_MAX_AGE = 14 * 60; // a minute under the backend's 15 min expiry
const REFRESH_MAX_AGE = 7 * 24 * 60 * 60;

export const isProd = process.env.NODE_ENV === "production";

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: isProd,
  sameSite: "lax" as const,
  path: "/b2b",
  maxAge,
});

export const accessCookieOptions = () => cookieOptions(ACCESS_MAX_AGE);
export const refreshCookieOptions = () => cookieOptions(REFRESH_MAX_AGE);

export const backendUrl = (path: string): string => `${getServerEnv().API_URL}${path}`;

/**
 * Tells the API who the visitor is; the secret is what makes it believe us. Vercel and our Nginx both overwrite
 * X-Real-IP with the connecting address, whereas a visitor can put anything first in X-Forwarded-For.
 */
export function clientIpHeaders(request: Request): Record<string, string> {
  const secret = getServerEnv().PORTAL_PROXY_SECRET;
  const ip = request.headers.get("x-real-ip")?.trim();
  return secret && ip ? { "X-Portal-Secret": secret, "X-Portal-Client-IP": ip } : {};
}

/** Ends the session on the API, so copies of its tokens stop working too. */
export async function endBackendSession(tokens: { access?: string; refresh?: string }): Promise<void> {
  if (!tokens.access && !tokens.refresh) return;
  try {
    const res = await fetch(backendUrl("/auth/logout"), {
      method: "POST",
      headers: {
        ...(tokens.refresh ? { Cookie: `refreshToken=${tokens.refresh}` } : {}),
        ...(tokens.access ? { Authorization: `Bearer ${tokens.access}` } : {}),
      },
      cache: "no-store",
    });
    if (!res.ok) console.error(`b2b: the API did not end the session (${res.status})`);
  } catch (error) {
    console.error("b2b: could not reach the API to end the session", error);
  }
}

interface Envelope<T> { data?: T; message?: string }

/** Exchanges the refresh token for a new access token; null if it is missing, expired or revoked. */
export async function refreshAccessToken(refreshToken: string | undefined): Promise<string | null> {
  if (!refreshToken) return null;
  try {
    const res = await fetch(backendUrl("/auth/refresh"), {
      method: "POST",
      headers: { Cookie: `refreshToken=${refreshToken}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const body = (await res.json()) as Envelope<{ accessToken?: string }>;
    return body.data?.accessToken ?? null;
  } catch {
    return null;
  }
}

/** Pulls the backend's `refreshToken` cookie value out of a login response. */
export function readRefreshToken(res: Response): string | null {
  const cookies = res.headers.getSetCookie();
  for (const c of cookies) {
    const m = /^refreshToken=([^;]+)/.exec(c);
    if (m?.[1]) return decodeURIComponent(m[1]);
  }
  return null;
}
