import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/features/b2b/components/PasswordResetForms";

export const metadata: Metadata = { title: "Forgot password" };

export default function B2BForgotPasswordPage() {
  return <div className="flex flex-1 items-center justify-center px-4 py-12"><ForgotPasswordForm /></div>;
}
