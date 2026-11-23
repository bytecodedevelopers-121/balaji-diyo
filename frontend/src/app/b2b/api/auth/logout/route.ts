import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, backendUrl } from "@/features/b2b/server/session";
import { requireCsrfHeader } from "@/features/b2b/server/csrf";

export async function POST(request: Request) {
  const blocked = requireCsrfHeader(request);
  if (blocked) return blocked;
  const jar = await cookies();
  // Best effort: tell the API to drop its refresh cookie too; local sign-out never depends on it.
  await fetch(backendUrl("/auth/logout"), { method: "POST", cache: "no-store" }).catch(() => undefined);
  const res = NextResponse.json({ status: "success", statusCode: 200, message: "Signed out" });
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) if (jar.has(name)) res.cookies.set(name, "", { path: "/b2b", maxAge: 0 });
  return res;
}
