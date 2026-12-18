import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ReviewPlatform {
  title: string;
  rating: string;
  iconSrc: string;
  /** Link to Balaji Diyo's own profile on that platform; leave out until the real URL is known. */
  href?: string;
  starClassName: string;
}

export const reviewPlatforms: ReviewPlatform[] = [
  {
    title: "Tripadvisor",
    rating: "5.0",
    iconSrc: "/images/testimonials/badge-tripadvisor.png",
    starClassName: "text-[#00aa6c]",
  },
  {
    title: "Facebook",
    rating: "4.9",
    iconSrc: "/images/testimonials/badge-facebook.png",
    starClassName: "text-[#1877f2]",
  },
  {
    title: "Google",
    rating: "5.0",
    iconSrc: "/images/testimonials/badge-google.png",
    starClassName: "text-[#fbbc04]",
  },
  {
    title: "Trustpilot",
    rating: "5.0",
    iconSrc: "/images/testimonials/badge-trustpilot.png",
    starClassName: "text-[#00b67a]",
  },
];

interface ReviewPlatformBadgeProps {
  platform: ReviewPlatform;
  className?: string;
}

/**
 * Reusable review-platform badge. The platform logo, title, score, and
 * stars remain separate elements so every review surface can resize,
 * link, or restyle the badge without depending on a flattened graphic.
 * The supplied legacy badge crop is used only as the logo source until
 * standalone third-party logo assets are provided.
 */
export function ReviewPlatformBadge({ platform, className }: ReviewPlatformBadgeProps) {
  const Tag = platform.href ? "a" : "div";
  return (
    <Tag
      {...(platform.href ? { href: platform.href, target: "_blank", rel: "noopener noreferrer" } : null)}
      aria-label={`Balaji Diyo Pvt. Ltd. reviews on ${platform.title}`}
      className={cn(
        "inline-flex h-14 items-center gap-2 rounded-full border border-brand-neutral-300 bg-brand-neutral-100 py-1 pr-4 pl-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-neutral-900",
        className,
      )}
    >
      <PlatformLogo title={platform.title} />
      <span className="min-w-0">
        <span className="block font-poppins text-[11px] leading-4 font-bold uppercase text-brand-neutral-900">
          {platform.title}
        </span>
        <span className="flex items-center gap-1 font-poppins text-xs leading-4 font-semibold text-brand-neutral-800">
          {platform.rating}
          <span className={cn("flex gap-px", platform.starClassName)} aria-hidden="true">
            {Array.from({ length: 5 }).map((_, index) => (
              <Star key={index} className="size-2.5" fill="currentColor" strokeWidth={1.5} />
            ))}
          </span>
        </span>
      </span>
    </Tag>
  );
}

/** A small logo for each platform, drawn inline so it always shows (no image file needed). Unknown names get their first letter. */
function PlatformLogo({ title }: { title: string }) {
  const name = title.trim().toLowerCase();
  const box = "size-11 shrink-0";
  if (name.startsWith("facebook")) {
    return (
      <svg viewBox="0 0 44 44" className={box} aria-hidden="true">
        <circle cx="22" cy="22" r="22" fill="#1877f2" />
        <path
          d="M24.4 35V23.6h3.6l.6-4.3h-4.2v-2.7c0-1.2.4-2.1 2.1-2.1h2.2V10.7c-.4 0-1.7-.2-3.2-.2-3.2 0-5.4 2-5.4 5.5v3.3H16.5v4.3h3.6V35h4.3Z"
          fill="#fff"
        />
      </svg>
    );
  }
  if (name.startsWith("google")) {
    return (
      <svg viewBox="0 0 44 44" className={box} aria-hidden="true">
        <circle cx="22" cy="22" r="21" fill="#fff" stroke="#dadce0" />
        <path d="M32.6 22.4c0-.7-.1-1.4-.2-2H22.2v3.9h5.8a5 5 0 0 1-2.2 3.3v2.7h3.5c2-1.9 3.3-4.7 3.3-7.9Z" fill="#4285f4" />
        <path d="M22.2 33c2.9 0 5.4-1 7.1-2.6l-3.5-2.7c-1 .6-2.2 1-3.6 1-2.8 0-5.2-1.9-6-4.4h-3.6v2.8A10.7 10.7 0 0 0 22.2 33Z" fill="#34a853" />
        <path d="M16.2 24.3a6.4 6.4 0 0 1 0-4.1v-2.8h-3.6a10.7 10.7 0 0 0 0 9.7l3.6-2.8Z" fill="#fbbc04" />
        <path d="M22.2 15.8c1.6 0 3 .6 4.1 1.6l3.1-3.1A10.7 10.7 0 0 0 12.6 17.4l3.6 2.8c.8-2.5 3.2-4.4 6-4.4Z" fill="#ea4335" />
      </svg>
    );
  }
  if (name.startsWith("trip")) {
    return (
      <svg viewBox="0 0 44 44" className={box} aria-hidden="true">
        <circle cx="22" cy="22" r="22" fill="#00aa6c" />
        <circle cx="15.5" cy="23" r="5.6" fill="#fff" />
        <circle cx="28.5" cy="23" r="5.6" fill="#fff" />
        <circle cx="15.5" cy="23" r="2.7" fill="#111" />
        <circle cx="28.5" cy="23" r="2.7" fill="#111" />
        <path d="M9 17.5c3-3.2 7.700-5 13-5s10 1.800 13 5h-4.400c-2.300-1.400-5.200-2.200-8.600-2.200s-6.300.8-8.600 2.200H9Z" fill="#fff" />
      </svg>
    );
  }
  if (name.startsWith("trust")) {
    return (
      <svg viewBox="0 0 44 44" className={box} aria-hidden="true">
        <rect width="44" height="44" rx="8" fill="#00b67a" />
        <path d="m22 8.500 3.800 8.100 8.700 1-6.500 5.900 1.800 8.700L22 27.900l-7.800 4.300 1.800-8.700-6.500-5.900 8.700-1L22 8.500Z" fill="#fff" />
      </svg>
    );
  }
  return (
    <span className={`${box} grid place-items-center rounded-full bg-brand-neutral-300 text-[16px] font-bold text-brand-neutral-900`} aria-hidden="true">
      {title.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
