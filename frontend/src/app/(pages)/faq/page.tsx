import type { Metadata } from "next";
import Link from "next/link";
import { Accordion } from "@/design/components/Accordion";
import { PageHero } from "@/design/components/ui";
import { DEFAULT_FAQS } from "@/design/faqs";
import { apiFetch } from "@/lib/api/api-client";
import { buildMetadata } from "@/lib/seo/metadata";
import type { Paginated } from "@/types/api.types";

export const metadata: Metadata = buildMetadata({ title: "FAQ", description: "Booking, payments, altitude and B2B questions.", path: "/faq" });

export default async function FaqPage() {
  const page = await apiFetch<Paginated<{ question: string; answer: string; isActive: boolean }>>("/faqs?isActive=true&perPage=100", {
    next: { revalidate: 900, tags: ["faqs"] },
  }).catch(() => null);
  const own = (page?.items ?? []).filter((f) => f.isActive);
  const items = own.length ? own : DEFAULT_FAQS.map(([question, answer]) => ({ question, answer }));

  return (
    <>
      <PageHero title="Frequently Asked Questions" sub="Quick answers about booking, payments, altitude and B2B." crumb="FAQ" />
      <section className="sec">
        <div className="wrap" style={{ maxWidth: 860 }}>
          <Accordion items={items} />
          <div className="center" style={{ marginTop: 30 }}>
            <p>Still have a question?</p>
            <Link className="btn red" style={{ marginTop: 10 }} href="/inquiry">Ask us</Link>
          </div>
        </div>
      </section>
    </>
  );
}
