import type { Metadata } from "next";
import Link from "next/link";
import { Cta, Empty, PageHero } from "@/design/components/ui";
import { Pagination } from "@/components/ui/Pagination";
import { getBlogCategories, getBlogs } from "@/features/blogs/api/get-blogs";
import { buildMetadata } from "@/lib/seo/metadata";
import { formatDate, stripHtml, truncate } from "@/design/format";
import type { BlogPost } from "@/features/blogs/types/blog.types";
import { getPageSections, resolveSection } from "@/features/page-content/api";
import { BLOG_DEFAULTS } from "@/features/page-content/listing-defaults";

export async function generateMetadata(): Promise<Metadata> {
  const { content } = resolveSection(await getPageSections("blog"), "seo", BLOG_DEFAULTS.seo);
  return buildMetadata({ title: content.title, description: content.description, path: "/blog" });
}

/** About 200 words a minute, never less than one. */
function readingTime(post: BlogPost): string {
  const words = stripHtml(post.content).split(/s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min read`;
}

/** A large photo story: picture fills the card, text sits on a shade at the bottom. */
function StoryCard({ post, lead }: { post: BlogPost; lead?: boolean }) {
  return (
    <Link href={`/blog/${post.slug}`} className={lead ? "bstory bfirst" : "bstory"}>
      {post.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.imageUrl} alt={post.title} decoding="async" />
      ) : null}
      <div className="bstory-in">
        <div className="bmeta">
          {post.categories[0] ? <b>{post.categories[0].title}</b> : null}
          <time dateTime={post.blogDate}>{formatDate(post.blogDate)}</time>
          <span>{readingTime(post)}</span>
        </div>
        <h2>{post.title}</h2>
        {lead ? <p>{truncate(post.abstract || stripHtml(post.content), 170)}</p> : null}
        <span className="bmore">Read the story <i>→</i></span>
      </div>
    </Link>
  );
}

/** A regular post card in the grid below. */
function PostCard({ post, index }: { post: BlogPost; index: number }) {
  return (
    <Link href={`/blog/${post.slug}`} className="bpost" style={{ ["--d" as string]: `${(index % 3) * 90}ms` }}>
      <div className="bpost-art">
        {post.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.imageUrl} alt={post.title} loading="lazy" decoding="async" />
        ) : null}
        {post.categories[0] ? <b>{post.categories[0].title}</b> : null}
      </div>
      <div className="bpost-body">
        <div className="bmeta">
          <time dateTime={post.blogDate}>{formatDate(post.blogDate)}</time>
          <span>{readingTime(post)}</span>
        </div>
        <h3>{post.title}</h3>
        <p>{truncate(post.abstract || stripHtml(post.content), 120)}</p>
        <span className="bmore">Read more <i>→</i></span>
      </div>
    </Link>
  );
}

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

  const [list, categories, sections] = await Promise.all([
    getBlogs({ page, perPage: PER_PAGE, categoryId, search }),
    getBlogCategories().catch(() => []),
    getPageSections("blog"),
  ]);
  // Banner text and photo are editable in the admin (Page Content → Blog Page).
  const hero = resolveSection(sections, "hero", BLOG_DEFAULTS.hero, ["subtitle"]);

  // The first page of the unfiltered list opens with its three newest posts as large photo stories.
  const stories = page === 1 && !categoryId && !search ? list.items.slice(0, 3) : [];
  const rest = list.items.slice(stories.length);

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
      <PageHero title={hero.content.title} sub={hero.content.subtitle} crumb="Blog" image={hero.isActive ? hero.content.image : undefined} edge="peaks" />
      <section className="sec blogx">
        <div className="wrap">
          <nav className="chiprow" aria-label="Blog categories">
            <Link className={categoryId ? "chip" : "chip on"} href="/blog">All posts</Link>
            {categories.map((c) => (
              <Link key={c.id} className={c.id === categoryId ? "chip on" : "chip"} href={`/blog?category=${c.id}`}>{c.title}</Link>
            ))}
          </nav>
          {stories.length ? (
            <div className={`bmag n${stories.length}`}>
              {stories.map((post, i) => <StoryCard key={post.id} post={post} lead={i === 0} />)}
            </div>
          ) : null}
          {rest.length ? (
            <div className="bgrid">
              {rest.map((post, i) => <PostCard key={post.id} post={post} index={i} />)}
            </div>
          ) : stories.length ? null : (
            <Empty>No blog posts found.</Empty>
          )}
          <div style={{ marginTop: 40, display: "flex", justifyContent: "center" }}>
            <Pagination currentPage={list.meta.currentPage} totalPages={list.meta.totalPages} buildHref={buildHref} />
          </div>
        </div>
      </section>
      <Cta />
    </>
  );
}
