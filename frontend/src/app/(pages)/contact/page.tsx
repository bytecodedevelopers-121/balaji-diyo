import type { Metadata } from "next";
import { COMPANY } from "@/design/company";
import { EnquiryForm } from "@/design/components/EnquiryForm";
import { Icon, PageHero } from "@/design/components/ui";
import { getSiteSettings } from "@/features/site-settings/api/get-site-settings";
import { buildMetadata } from "@/lib/seo/metadata";
import { Reveal } from "@/design/components/Reveal";

export const metadata: Metadata = buildMetadata({ title: "Contact Us", description: "Reach our Kathmandu, Pokhara and Varanasi offices.", path: "/contact" });

export default async function ContactPage() {
  const { socialLinks } = await getSiteSettings();
  return (
    <>
      <PageHero title="Contact Us" sub="We reply to every message – usually within a few hours." crumb="Contact" />
      <section className="sec">
        <div className="wrap">
          <div className="tgrid g2">
            <Reveal className="panel">
              <h3 style={{ marginBottom: 18 }}>Send us a message</h3>
              <EnquiryForm />
            </Reveal>
            <Reveal className="d1">
              {COMPANY.offices.map((o) => (
                <div key={o.name} className="panel" style={{ marginBottom: 18, padding: 24 }}>
                  <h3 style={{ fontSize: "1.05rem", color: "var(--red)" }}>{o.name}</h3>
                  <p style={{ margin: "6px 0" }}><Icon name="pin" /> {o.address}</p>
                  <p>
                    <Icon name="phone" />{" "}
                    {o.phones.map((p) => (
                      <a key={p} href={`tel:${p.replace(/\s/g, "")}`} style={{ whiteSpace: "nowrap", marginRight: 10 }}>{p}</a>
                    ))}
                  </p>
                  <p><Icon name="mail" /> <a href={`mailto:${o.email}`}>{o.email}</a></p>
                  <a className="btn line sm" style={{ marginTop: 10 }} href={o.mapUrl} target="_blank" rel="noopener noreferrer">
                    <Icon name="pin" /> View on Google Maps
                  </a>
                </div>
              ))}
              <div className="panel" style={{ padding: 20 }}>
                <b>Follow us</b>
                <p style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 8 }}>
                  {socialLinks.map((s) => <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a>)}
                </p>
              </div>
            </Reveal>
          </div>
          <div className="tgrid g2" style={{ marginTop: 30 }}>
            {COMPANY.offices.slice(0, 2).map((o) => (
              <Reveal key={o.name} className="panel" style={{ padding: 0, overflow: "hidden" }}>
                <div style={{ padding: "16px 20px" }}>
                  <h3 style={{ fontSize: "1.05rem", color: "var(--red)" }}>{o.name}</h3>
                  <p style={{ margin: "4px 0 0", fontSize: ".9rem" }}>{o.listing}</p>
                </div>
                <iframe
                  title={`${o.name} location`}
                  src={`https://maps.google.com/maps?q=${encodeURIComponent(o.mapQuery)}&z=17&output=embed`}
                  style={{ display: "block", width: "100%", height: 300, border: 0 }}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
