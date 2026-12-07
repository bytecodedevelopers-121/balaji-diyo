import { CmsProse } from "@/components/ui/CmsProse";
import { getPageSections } from "@/features/page-content/api";
import { LEGAL } from "../legal";
import { PageHero } from "./ui";
import { Reveal } from "@/design/components/Reveal";

/** Shows the text saved in the admin (Page Content) when there is one, otherwise the template draft. */
export async function LegalPage({ kind, title, sub }: { kind: keyof typeof LEGAL; title: string; sub: string }) {
  const content = (await getPageSections(kind)).content?.content;
  const saved = content?.body;
  return (
    <>
      <PageHero title={title} sub={sub} />
      <section className="sec">
        <Reveal className="wrap article">
          {typeof saved === "string" && saved.trim() ? (
            <CmsProse html={saved} />
          ) : (
            LEGAL[kind].map(([heading, text]) => (
              <div key={heading}>
                <h3>{heading}</h3>
                <p dangerouslySetInnerHTML={{ __html: text }} />
              </div>
            ))
          )}
        </Reveal>
      </section>
    </>
  );
}
