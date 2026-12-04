import type { Metadata } from "next";
import { CategoryListing } from "@/design/components/ListingPage";
import { CATEGORIES } from "@/design/catalog.shared";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({ title: CATEGORIES.trekking.name, description: CATEGORIES.trekking.text, path: "/trekking" });

export default function Page() {
  return <CategoryListing category="trekking" />;
}
