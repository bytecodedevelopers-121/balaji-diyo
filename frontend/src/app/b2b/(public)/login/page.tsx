import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/features/b2b/components/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function B2BLoginPage() {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <Suspense><LoginForm /></Suspense>
    </div>
  );
}
