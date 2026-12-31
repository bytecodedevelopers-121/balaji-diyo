import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, endBackendSession } from "@/features/b2b/server/session";
import { requireCsrfHeader } from "@/features/b2b/server/csrf";

export async function POST(request: Request) {
  const blocked = requireCsrfHeader(request);
  if (blocked) return blocked;
  const jar = await cookies();
  // The browser is signed out even if the API can't be reached.
  await endBackendSession({ access: jar.get(ACCESS_COOKIE)?.value, refresh: jar.get(REFRESH_COOKIE)?.value });
  const res = NextResponse.json({ status: "success", statusCode: 200, message: "Signed out" });
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) if (jar.has(name)) res.cookies.set(name, "", { path: "/b2b", maxAge: 0 });
  return res;
}
