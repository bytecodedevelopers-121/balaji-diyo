import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/features/b2b/components/PasswordResetForms";

export const metadata: Metadata = { title: "Reset password" };

export default function B2BResetPasswordPage() {
  return <div className="flex flex-1 items-center justify-center px-4 py-12"><Suspense><ResetPasswordForm /></Suspense></div>;
}
