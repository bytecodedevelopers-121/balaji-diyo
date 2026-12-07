import type { Metadata } from "next";
import { ReviewCards } from "@/design/components/ReviewCards";
import { Cta, Empty, PageHero } from "@/design/components/ui";
import { getTestimonials } from "@/features/testimonials/api/get-testimonials";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({ title: "Testimonials", description: "Reviews and travel experiences from our guests.", path: "/reviews" });

export default async function ReviewsPage() {
  const reviews = await getTestimonials().then((r) => r.items).catch(() => []);
  return (
    <>
      <PageHero title="Testimonials" sub="Reviews, ratings and travel experiences." />
      <section className="sec voices pcx">
        <div className="wrap">
          {reviews.length ? <ReviewCards reviews={reviews} full /> : <Empty>No reviews yet.</Empty>}
        </div>
      </section>
      <Cta />
    </>
  );
}
