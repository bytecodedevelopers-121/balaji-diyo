import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, accessCookieOptions, backendUrl, refreshAccessToken } from "@/features/b2b/server/session";

const NO_STORE = { "Cache-Control": "private, no-store" };

/** Current partner session (identity, agency role, partner status) from the API's /auth/me. */
export async function GET() {
  const jar = await cookies();
  let token = jar.get(ACCESS_COOKIE)?.value;
  let refreshed: string | null = null;
  const unauth = () => NextResponse.json({ status: "error", statusCode: 401, message: "Please sign in" }, { status: 401, headers: NO_STORE });

  const call = (t: string) => fetch(backendUrl("/auth/me"), { headers: { Authorization: `Bearer ${t}` }, cache: "no-store" });
  if (!token) { refreshed = await refreshAccessToken(jar.get(REFRESH_COOKIE)?.value); token = refreshed ?? undefined; }
  if (!token) return unauth();
  let res = await call(token);
  if (res.status === 401 && !refreshed) {
    refreshed = await refreshAccessToken(jar.get(REFRESH_COOKIE)?.value);
    if (refreshed) res = await call(refreshed);
  }
  if (!res.ok) return unauth();
  const body = (await res.json()) as { data?: { b2bPartnerId?: string | null } };
  // A staff session left over from when staff worked in the portal ends here; staff now use the admin app.
  if (!body.data?.b2bPartnerId) {
    const ended = unauth();
    for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) ended.cookies.set(name, "", { path: "/b2b", maxAge: 0 });
    return ended;
  }
  const out = NextResponse.json(body, { headers: NO_STORE });
  if (refreshed) out.cookies.set(ACCESS_COOKIE, refreshed, accessCookieOptions());
  return out;
}
