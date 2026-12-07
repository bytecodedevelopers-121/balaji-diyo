import type { Metadata } from "next";
import type { ReactNode } from "react";

// The partner portal is a logged-in tool: never indexed, never cached.
export const metadata: Metadata = {
  title: { default: "Partner portal", template: "%s | Partner portal" },
  robots: { index: false, follow: false },
};

export default function B2BLayout({ children }: { children: ReactNode }) {
  return <div className="flex min-h-screen flex-col bg-(--b2b-canvas)">{children}</div>;
}
