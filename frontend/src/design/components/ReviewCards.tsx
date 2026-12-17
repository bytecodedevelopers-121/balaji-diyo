import type { Testimonial } from "@/features/testimonials/types/testimonial.types";
import { stripHtml, truncate } from "../format";
import { Reveal } from "@/design/components/Reveal";

/** "Postcard" testimonials. Only real reviews from the admin are shown. */
export function ReviewCards({ reviews, full = false }: { reviews: Testimonial[]; full?: boolean }) {
  return (
    <div className="pcgrid">
      {reviews.map((r) => (
        <Reveal key={r.id} className="pc">
          <div className="pcstamp">▲<small>Nepal</small></div>
          <div className="pcpm">
            {r.countryName ? <span>{r.countryName}</span> : null}
            {r.reviewDate ? <span>{r.reviewDate.slice(0, 4)}</span> : null}
          </div>
          <p className="pcto">Dear Balaji Diyo team,</p>
          <p className="pctx">{full ? stripHtml(r.review) : truncate(stripHtml(r.review), 220)}</p>
          <div className="pcst">{"★".repeat(Math.max(0, Math.min(5, Math.round(Number(r.reviewRating ?? 5)))))}</div>
          <div className="pcwho">— <b>{r.fullName}</b>{r.countryName ? `, ${r.countryName}` : ""}</div>
        </Reveal>
      ))}
    </div>
  );
}
