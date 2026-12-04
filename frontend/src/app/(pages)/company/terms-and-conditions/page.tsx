import type { Metadata } from "next";
import { LegalPage } from "@/design/components/LegalPage";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({ title: "Terms & Conditions", description: "Rules governing use of this website and our travel services.", path: "/company/terms-and-conditions" });

export default function Page() {
  return <LegalPage kind="terms" title="Terms & Conditions" sub="Rules governing use of this website and our travel services." />;
}
