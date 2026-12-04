import type { BlogPost } from "@/features/blogs/types/blog.types";
import { formatDate, stripHtml, truncate } from "../format";
import { Reveal } from "@/design/components/Reveal";

export function BlogCard({ post }: { post: BlogPost }) {
  return (
    <Reveal href={`/blog/${post.slug}`} className="card post tilt">
      <div className="art">
        {post.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.imageUrl} alt={post.title} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : null}
        {post.categories[0] ? <span className="tag">{post.categories[0].title}</span> : null}
      </div>
      <div className="body">
        <time dateTime={post.blogDate}>{formatDate(post.blogDate)}</time>
        <h3>{post.title}</h3>
        <p style={{ fontSize: ".93rem", color: "#9a6f12" }}>{truncate(post.abstract || stripHtml(post.content), 130)}</p>
        <span style={{ color: "var(--red)", fontWeight: 700, marginTop: "auto" }}>Read more →</span>
      </div>
    </Reveal>
  );
}
