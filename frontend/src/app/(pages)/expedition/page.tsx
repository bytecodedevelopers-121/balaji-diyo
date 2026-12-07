import type { Metadata } from "next";
import { CategoryListing } from "@/design/components/ListingPage";
import { CATEGORIES } from "@/design/catalog.shared";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({ title: CATEGORIES.expedition.name, description: CATEGORIES.expedition.text, path: "/expedition" });

export default function Page() {
  return <CategoryListing category="expedition" />;
}
