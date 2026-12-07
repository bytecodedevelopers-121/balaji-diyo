import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Cta, PageHero } from "@/design/components/ui";
import { formatDate } from "@/design/format";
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
          <Link className="btn red" href="/blog" style={{ marginTop: 24 }}>← Back to blog</Link>
        </div>
      </section>
      <Cta />
    </>
  );
}
