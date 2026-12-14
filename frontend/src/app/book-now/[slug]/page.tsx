import { permanentRedirect } from "next/navigation";
import { tripHref } from "@/lib/trip-href";
import { getAllPackageSlugs } from "../../[slug]/data";

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Direct booking is disabled on the public site, which takes enquiries only.
 * Old /book-now links and bookmarks land on the package page instead.
 */
export async function generateStaticParams() {
  return (await getAllPackageSlugs()).map((slug) => ({ slug }));
}

export default async function BookNowPage({ params }: PageProps) {
  const { slug } = await params;
  permanentRedirect(tripHref(slug));
}
