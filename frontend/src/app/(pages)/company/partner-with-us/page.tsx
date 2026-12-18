import type { Metadata } from "next";
import { PartnerForm } from "@/design/components/PartnerForm";
import { PageHero } from "@/design/components/ui";
import { Reveal } from "@/design/components/Reveal";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({
  title: "Partner with Us",
  description: "Travel agencies, brands, creators and affiliates – partner with Balaji Diyo Tours & Travels.",
  path: "/company/partner-with-us",
});

export default function PartnerWithUsPage() {
  return (
    <>
      <PageHero title="Partner with Us" sub="Tell us about your business and how we can grow together." crumb="Partner with Us" />
      <section className="sec">
        <div className="wrap" style={{ maxWidth: 820 }}>
          <Reveal className="panel">
            <PartnerForm />
          </Reveal>
        </div>
      </section>
    </>
  );
}
