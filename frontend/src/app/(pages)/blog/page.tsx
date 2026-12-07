import type { Metadata } from "next";
import Link from "next/link";
import { BlogCard } from "@/design/components/BlogCard";
import { Cta, Empty, PageHero } from "@/design/components/ui";
import { Pagination } from "@/components/ui/Pagination";
import { getBlogCategories, getBlogs } from "@/features/blogs/api/get-blogs";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({
  title: "Nepal Travel Blog",
  description: "Trekking guides, route and weather tips, costs, permits and packing lists for Nepal from the Balaji Diyo team.",
  path: "/blog",
});

interface PageProps {
  searchParams: Promise<{ page?: string; category?: string; search?: string }>;
}

const PER_PAGE = 9;

/** Blog: category filter and a paginated grid. */
export default async function BlogPage({ searchParams }: PageProps) {
  const query = await searchParams;
  const page = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const categoryId = query.category || undefined;
  const search = query.search?.trim() || undefined;

  const [list, categories] = await Promise.all([
    getBlogs({ page, perPage: PER_PAGE, categoryId, search }),
    getBlogCategories().catch(() => []),
  ]);

  const buildHref = (target: number) => {
    const params = new URLSearchParams();
    if (target > 1) params.set("page", String(target));
    if (categoryId) params.set("category", categoryId);
    if (search) params.set("search", search);
    const qs = params.toString();
    return qs ? `/blog?${qs}` : "/blog";
  };

  return (
    <>
      <PageHero title="Blog" sub="Travel stories, yatra guides and trekking tips." />
      <section className="sec">
        <div className="wrap">
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 30 }}>
            <Link className={`btn ${categoryId ? "line" : "red"} sm`} href="/blog">All</Link>
            {categories.map((c) => (
              <Link key={c.id} className={`btn ${c.id === categoryId ? "red" : "line"} sm`} href={`/blog?category=${c.id}`}>{c.title}</Link>
            ))}
          </div>
          <div className="tgrid g3">
            {list.items.length ? list.items.map((post) => <BlogCard key={post.id} post={post} />) : <Empty>No blog posts found.</Empty>}
          </div>
          <div style={{ marginTop: 40, display: "flex", justifyContent: "center" }}>
            <Pagination currentPage={list.meta.currentPage} totalPages={list.meta.totalPages} buildHref={buildHref} />
          </div>
        </div>
      </section>
      <Cta />
    </>
  );
}
