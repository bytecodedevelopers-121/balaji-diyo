import type { Metadata } from "next";
import { ReviewCards } from "@/design/components/ReviewCards";
import { Cta, Empty, PageHero } from "@/design/components/ui";
import { getTestimonials } from "@/features/testimonials/api/get-testimonials";
import { buildMetadata } from "@/lib/seo/metadata";
import { getPageSections, resolveSection } from "@/features/page-content/api";
import { REVIEWS_PAGE_DEFAULTS } from "@/features/page-content/listing-defaults";

export async function generateMetadata(): Promise<Metadata> {
  const { content } = resolveSection(await getPageSections("reviews"), "seo", REVIEWS_PAGE_DEFAULTS.seo);
  return buildMetadata({ title: content.title, description: content.description, path: "/reviews" });
}

export default async function ReviewsPage() {
  const [reviews, sections] = await Promise.all([getTestimonials().then((r) => r.items ?? []).catch(() => []), getPageSections("reviews")]);
  const hero = resolveSection(sections, "hero", REVIEWS_PAGE_DEFAULTS.hero, ["subtitle"]);
  return (
    <>
      <PageHero title={hero.content.title} sub={hero.content.subtitle} crumb="Testimonials" image={hero.isActive ? hero.content.image : undefined} />
      <section className="sec voices pcx">
        <div className="wrap">
          {reviews.length ? <ReviewCards reviews={reviews} full /> : <Empty>No reviews yet.</Empty>}
        </div>
      </section>
      <Cta />
    </>
  );
}
