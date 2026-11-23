import { NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, accessCookieOptions, backendUrl, readRefreshToken, refreshCookieOptions } from "@/features/b2b/server/session";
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
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email: credentials.email, password: credentials.password }),
    cache: "no-store",
  });
  const body = (await login.json().catch(() => ({}))) as Envelope<{ accessToken?: string }>;
  if (!login.ok || !body.data?.accessToken) return fail(login.status === 429 ? 429 : 401, login.status === 429 ? "Too many attempts, please try again later" : "Invalid email or password");

  const accessToken = body.data.accessToken;
  const refreshToken = readRefreshToken(login);

  // This portal is for agency accounts only; staff sign in to the admin panel.
  const me = await fetch(backendUrl("/auth/me"), { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
  const meBody = (await me.json().catch(() => ({}))) as Envelope<Me>;
  if (!me.ok || !meBody.data?.b2bPartnerId) return fail(403, "This sign-in is for partner agencies. Staff accounts use the admin panel.");

  const res = NextResponse.json({ status: "success", statusCode: 200, message: "Signed in", data: { user: meBody.data } });
  res.cookies.set(ACCESS_COOKIE, accessToken, accessCookieOptions());
  if (refreshToken) res.cookies.set(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
  return res;
}
