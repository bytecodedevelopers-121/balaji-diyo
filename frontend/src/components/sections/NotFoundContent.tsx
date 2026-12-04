import Link from "next/link";
import { PageHero } from "@/design/components/ui";

/** The 404 message shared by the root and route-group `not-found` files. */
export function NotFoundContent() {
  return (
    <>
      <PageHero title="Page not found" sub="We couldn't find the page you were looking for. It may have moved or no longer exists." crumb="404" />
      <section className="sec">
        <div className="wrap center">
          <Link className="btn red" href="/">Return home</Link>
        </div>
      </section>
    </>
  );
}
