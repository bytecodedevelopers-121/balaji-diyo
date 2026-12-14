import type { Metadata } from "next";
import { getCatalog } from "@/design/catalog";
import { EnquiryForm } from "@/design/components/EnquiryForm";
import { PageHero } from "@/design/components/ui";
import { buildMetadata } from "@/lib/seo/metadata";
import { Reveal } from "@/design/components/Reveal";

export const metadata: Metadata = buildMetadata({ title: "Inquiry", description: "Tell us about your journey and get a tailored quote.", path: "/inquiry" });

export default async function InquiryPage({ searchParams }: { searchParams: Promise<{ package?: string }> }) {
  const { package: packageParam } = await searchParams;
  const packages = await getCatalog();
  const defaultPackageId = packages.find((p) => p.id === packageParam)?.id;
  return (
    <>
      <PageHero title="Inquiry" sub="Tell us about your dream journey – we will reply with a tailored quote." />
      <section className="sec">
        <div className="wrap" style={{ maxWidth: 820 }}>
          <Reveal className="panel">
            <EnquiryForm packages={packages.map(({ id, title }) => ({ id, title }))} defaultPackageId={defaultPackageId} submitLabel="Send Inquiry" />
          </Reveal>
        </div>
      </section>
    </>
  );
}
