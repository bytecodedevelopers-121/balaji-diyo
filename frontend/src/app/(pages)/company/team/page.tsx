import type { Metadata } from "next";
import { Cta, Empty, PageHero } from "@/design/components/ui";
import { getTeamMembers } from "@/features/team/api/get-team-members";
import { buildMetadata } from "@/lib/seo/metadata";
import { Reveal } from "@/design/components/Reveal";

export const metadata: Metadata = buildMetadata({ title: "Our Team", description: "The people who plan and guide every journey.", path: "/company/team" });

export default async function TeamPage() {
  const members = (await getTeamMembers().catch(() => [])).sort((a, b) => a.positionOrder - b.positionOrder);
  return (
    <>
      <PageHero title="Our Team" sub="The people who plan, guide and look after every journey." crumb="Team" />
      <section className="sec">
        <div className="wrap">
          <div className="tgrid g4">
            {members.length ? (
              members.map((m) => {
                const card = (
                  <>
                    <div className="av">
                      {m.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.photoUrl} alt={m.fullName} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }} />
                      ) : (
                        <b>{m.fullName.split(" ").map((w) => w[0]).join("").slice(0, 2)}</b>
                      )}
                    </div>
                    <h3>{m.fullName}</h3>
                    <p style={{ color: "var(--red)", fontWeight: 700, fontSize: ".9rem" }}>{m.position}</p>
                    {m.memberEmail ? <p style={{ fontSize: ".8rem", marginTop: 6 }}>{m.memberEmail}</p> : null}
                  </>
                );
                return m.slug ? (
                  <Reveal key={m.id} href={`/company/team/${m.slug}`} className="card team tilt">{card}</Reveal>
                ) : (
                  <Reveal key={m.id} className="card team tilt">{card}</Reveal>
                );
              })
            ) : (
              <Empty>Team profiles are coming soon.</Empty>
            )}
          </div>
        </div>
      </section>
      <Cta />
    </>
  );
}
