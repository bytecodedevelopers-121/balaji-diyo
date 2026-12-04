import type { Metadata } from "next";
import { LegalPage } from "@/design/components/LegalPage";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({ title: "Refund Policy", description: "Cancellations, changes and refunds.", path: "/company/refund-policy" });

export default function Page() {
  return <LegalPage kind="refund" title="Refund Policy" sub="Cancellations, changes and refunds." />;
}
