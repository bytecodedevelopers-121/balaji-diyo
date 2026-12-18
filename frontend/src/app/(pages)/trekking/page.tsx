import type { Metadata } from "next";
import { CategoryListing } from "@/design/components/ListingPage";
import { getPageSections, resolveSection } from "@/features/page-content/api";
import { CATEGORY_PAGE_DEFAULTS } from "@/features/page-content/listing-defaults";
import { buildMetadata } from "@/lib/seo/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const { content } = resolveSection(await getPageSections("trekking"), "seo", CATEGORY_PAGE_DEFAULTS.trekking.seo);
  return buildMetadata({ title: content.title, description: content.description, path: "/trekking" });
}

export default function Page() {
  return <CategoryListing category="trekking" />;
}
