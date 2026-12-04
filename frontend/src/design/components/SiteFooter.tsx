import Link from "next/link";
import { COMPANY } from "../company";
import { WORDMARK_PATH, WORDMARK_VIEWBOX } from "../wordmark";
import { Icon } from "./ui";

const EXPLORE = [
  ["/about-us", "About"], ["/tours", "Tour"], ["/trekking", "Trekking"], ["/expedition", "Expedition"],
  ["/destinations", "Destinations"], ["/packages", "Packages"], ["/gallery", "Gallery"], ["/blog", "Blog"], ["/company/team", "Team"],
];

const SUPPORT = [
  ["/faq", "FAQ"], ["/reviews", "Testimonials"], ["/inquiry", "Inquiry"], ["/contact", "Contact Us"], ["/b2b", "B2B Portal"],
  ["/online-payment", "Online Payment"], ["/banking-details", "Banking Details"], ["/company/legal-documents", "Legal Documents"],
  ["/company/terms-and-conditions", "Terms & Conditions"], ["/company/privacy-policy", "Privacy Policy"], ["/company/refund-policy", "Refund Policy"],
];

export function SiteFooter({ socialLinks }: { socialLinks: { label: string; href: string }[] }) {
  return (
    <footer id="foot">
      <div className="wrap">
        <div className="cols">
          <div>
            <div className="flogo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/design/logo-t2.png" alt={COMPANY.name} loading="lazy" />
            </div>
            <p className="fabout">{COMPANY.tagline}</p>
            <p className="fservices">
              <span>Nepal DMC</span>
              <span>B2B Deal</span>
              <span>Kailash Mansarovar Organizer</span>
            </p>
            <p className="fsocial">
              {socialLinks.map((s) => <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a>)}
            </p>
          </div>
          <div>
            <h4>Explore</h4>
            {EXPLORE.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          </div>
          <div>
            <h4>Support</h4>
            {SUPPORT.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          </div>
          <div>
            <h4>Our Offices</h4>
            {COMPANY.offices.slice(0, 2).map((o) => (
              <p className="fo" key={o.name}>
                <b>{o.name.replace(" (Head Office)", "")}</b>
                {o.address}
                <br />
                {o.phones.map((p) => <a key={p} href={`tel:${p.replace(/\s/g, "")}`}>{p}</a>)}
                <a href={o.mapUrl} target="_blank" rel="noopener noreferrer"><Icon name="pin" /> Google Maps</a>
              </p>
            ))}
          </div>
        </div>
        <p className="fbel">We believe in transparency, trust, accountability and long-term relationships.</p>
        <div className="fmantra">
          <p>ॐ नमः शिवाय &nbsp;&nbsp; हर हर महादेव!</p>
          <p className="s">{COMPANY.motto}।</p>
        </div>
        <div className="fword">
          <b className="fwsvg" role="img" aria-label="Balaji Diyo">
            <svg viewBox={WORDMARK_VIEWBOX} aria-hidden="true">
              <path fill="currentColor" fillRule="evenodd" d={WORDMARK_PATH} />
            </svg>
          </b>
        </div>
        <div className="bt">
          <span>© {new Date().getFullYear()} {COMPANY.name}. All rights reserved.</span>
          <span>Sacred Journey, Beyond Borders</span>
          <span className="dev">
            Developed by <a href="https://bytecodedevelopers.com/" target="_blank" rel="noopener noreferrer">Bytecode Developers</a>
          </span>
        </div>
      </div>
    </footer>
  );
}
