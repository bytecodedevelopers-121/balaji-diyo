import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ChangeTemporaryPasswordForm } from "@/features/b2b/components/ChangeTemporaryPasswordForm";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/features/b2b/server/session";

export const metadata: Metadata = { title: "Set your password" };

/** First sign-in with a temporary password. Needs a session; the API is still the authority on every call. */
export default async function B2BChangePasswordPage() {
  const jar = await cookies();
  if (!jar.has(ACCESS_COOKIE) && !jar.has(REFRESH_COOKIE)) redirect("/b2b/login");
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <Suspense><ChangeTemporaryPasswordForm /></Suspense>
    </div>
  );
}
