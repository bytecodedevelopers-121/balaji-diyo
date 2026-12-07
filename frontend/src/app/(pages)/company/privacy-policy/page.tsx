import type { Metadata } from "next";
import { LegalPage } from "@/design/components/LegalPage";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({ title: "Privacy Policy", description: "How we collect and use your information.", path: "/company/privacy-policy" });

export default function Page() {
  return <LegalPage kind="privacy" title="Privacy Policy" sub="How we collect and use your information." />;
}
