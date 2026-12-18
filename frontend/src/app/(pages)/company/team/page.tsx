import type { Metadata } from "next";
import { Cta, Empty, PageHero } from "@/design/components/ui";
import { getTeamMembers } from "@/features/team/api/get-team-members";
import { buildMetadata } from "@/lib/seo/metadata";
import { getPageSections, resolveSection } from "@/features/page-content/api";
import { TEAM_DEFAULTS } from "@/features/page-content/company-defaults";
import { TeamShowcase, type ShowcaseMember } from "@/design/components/TeamShowcase";

export async function generateMetadata(): Promise<Metadata> {
  const { content } = resolveSection(await getPageSections("team"), "seo", TEAM_DEFAULTS.seo);
  return buildMetadata({ title: content.title, description: content.description, path: "/company/team" });
}

/** Admin descriptions are HTML: strip tags, decode entities and cut at a word boundary. */
function summarize(html: string | null, max = 190) {
  const text = (html ?? "")
    .replace(/<\/(p|li|h[1-6]|div)>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  return text.slice(0, max).replace(/\s+\S*$/, "") + "…";
}

export default async function TeamPage() {
  const [rawMembers, sections] = await Promise.all([getTeamMembers().catch(() => []), getPageSections("team")]);
  const members = rawMembers.sort((a, b) => a.positionOrder - b.positionOrder);
  const hero = resolveSection(sections, "hero", TEAM_DEFAULTS.hero, ["subtitle"]);
  const showcase: ShowcaseMember[] = members.map((m) => ({
    id: m.id,
    fullName: m.fullName,
    position: m.position,
    photoUrl: m.photoUrl,
    email: m.memberEmail,
    phone: m.memberPhone,
    summary: summarize(m.description),
    slug: m.slug,
  }));
  return (
    <>
      <PageHero title={hero.content.title} sub={hero.content.subtitle} crumb="Team" image={hero.isActive ? hero.content.image : undefined} />
      <section className="sec">
        <div className="wrap">
          {members.length ? <TeamShowcase members={showcase} /> : <Empty>Team profiles are coming soon.</Empty>}
        </div>
      </section>
      <Cta />
    </>
  );
}
