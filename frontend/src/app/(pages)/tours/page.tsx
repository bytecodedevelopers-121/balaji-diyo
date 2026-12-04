import type { Metadata } from "next";
import { CategoryListing } from "@/design/components/ListingPage";
import { CATEGORIES } from "@/design/catalog.shared";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({ title: CATEGORIES.tour.name, description: CATEGORIES.tour.text, path: "/tours" });

export default function Page() {
  return <CategoryListing category="tour" />;
}
