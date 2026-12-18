import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Cta, PageHero } from "@/design/components/ui";
import { formatDate } from "@/design/format";
import { getDestinations } from "@/design/catalog";
import { CmsProse } from "@/components/ui/CmsProse";
import { getBlogBySlug } from "@/features/blogs/api/get-blog-by-slug";
import { blogExcerpt } from "@/features/blogs/lib/format";
import { normalizeCmsHtml } from "@/features/pages/lib/normalize-cms-html";
import { buildMetadata } from "@/lib/seo/metadata";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogBySlug(slug);
  if (!post) return buildMetadata({ title: "Page Not Found", path: `/blog/${slug}`, noIndex: true });
  return buildMetadata({
    title: post.title,
    description: blogExcerpt(post, 160),
    path: `/blog/${slug}`,
    image: post.imageUrl ?? undefined,
  });
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = await getBlogBySlug(slug);
  if (!post) notFound();

  // Destinations tagged on the post, linked to their destination page when it exists.
  const allDestinations = post.destinations?.length ? await getDestinations([]) : [];
  const postDestinations = (post.destinations ?? []).map((d) => ({
    id: d.id,
    title: d.title,
    href: allDestinations.find((x) => x.categoryIds.includes(d.id)) ? `/destinations/${allDestinations.find((x) => x.categoryIds.includes(d.id))!.slug}` : null,
  }));

  return (
    <>
      <PageHero title={post.title} sub={[post.categories[0]?.title, formatDate(post.blogDate)].filter(Boolean).join(" · ")} crumb="Blog" />
      <section className="sec">
        <div className="wrap article">
          {post.imageUrl ? (
            <div className="pd-art" style={{ marginBottom: 30 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={post.imageUrl} alt={post.title} style={{ width: "100%", maxHeight: 560, objectFit: "cover", display: "block" }} />
            </div>
          ) : null}
          <CmsProse html={normalizeCmsHtml(post.content)} />
          {postDestinations.length > 0 ? (
            <div style={{ marginTop: 26, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
              <b>Destinations:</b>
              {postDestinations.map((d) =>
                d.href ? (
                  <Link key={d.id} href={d.href} className="btn ghost sm">{d.title}</Link>
                ) : (
                  <span key={d.id} className="btn ghost sm" style={{ cursor: "default" }}>{d.title}</span>
                ),
              )}
            </div>
          ) : null}
          <Link className="btn red" href="/blog" style={{ marginTop: 24 }}>← Back to blog</Link>
        </div>
      </section>
      <Cta />
    </>
  );
}
