import { NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, accessCookieOptions, backendUrl, clientIpHeaders, endBackendSession, readRefreshToken, refreshCookieOptions } from "@/features/b2b/server/session";
import { requireCsrfHeader } from "@/features/b2b/server/csrf";

interface Envelope<T> { data?: T; message?: string; errors?: unknown }
interface Me { b2bPartnerId?: string | null }

const fail = (status: number, message: string) => NextResponse.json({ status: "error", statusCode: status, message }, { status });

export async function POST(request: Request) {
  const blocked = requireCsrfHeader(request);
  if (blocked) return blocked;

  let credentials: { email?: unknown; password?: unknown };
  try { credentials = (await request.json()) as typeof credentials; } catch { return fail(400, "Invalid request"); }
  if (typeof credentials.email !== "string" || typeof credentials.password !== "string") return fail(400, "Email and password are required");

  const login = await fetch(backendUrl("/auth/login"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...clientIpHeaders(request) },
    body: JSON.stringify({ email: credentials.email, password: credentials.password }),
    cache: "no-store",
  });
  const body = (await login.json().catch(() => ({}))) as Envelope<{ accessToken?: string }>;
  if (login.status === 429) return fail(429, "Too many attempts, please try again later");
  // The only credential-specific message passed through: the password was right but the temporary one has expired.
  if (login.status === 401 && body.message?.startsWith("Your temporary password has expired")) return fail(401, body.message);
  if (!login.ok || !body.data?.accessToken) return fail(401, "Invalid email or password");

  const accessToken = body.data.accessToken;
  const refreshToken = readRefreshToken(login);

  const me = await fetch(backendUrl("/auth/me"), { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
  const meBody = (await me.json().catch(() => ({}))) as Envelope<Me>;
  // No cookie is set below, so the session just issued would otherwise stay open unused.
  const drop = () => endBackendSession({ access: accessToken, refresh: refreshToken ?? undefined });
  if (!me.ok || !meBody.data) { await drop(); return fail(401, "Invalid email or password"); }
  // Staff work in the admin app.
  if (!meBody.data.b2bPartnerId) { await drop(); return fail(403, "This sign-in is for partner agencies. Balaji Diyo staff sign in to the admin app."); }

  const res = NextResponse.json({ status: "success", statusCode: 200, message: "Signed in", data: { user: meBody.data } });
  res.cookies.set(ACCESS_COOKIE, accessToken, accessCookieOptions());
  if (refreshToken) res.cookies.set(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
  return res;
}
