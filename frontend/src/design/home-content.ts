import { ICONS, type IconName } from "./icons";

/**
 * Built-in copy of the homepage sections editable in the admin (Page Content → Home Page).
 * The admin's field defaults (frontend-admin `constants/pageContent.ts`) mirror these.
 */
export interface SplitContent {
  eyebrow: string;
  title: string;
  titleAccent: string;
  text: string;
  points: { text: string }[];
  buttonLabel: string;
  buttonHref: string;
  image: string;
  imageAlt: string;
}

export interface PartnersContent extends SplitContent {
  secondButtonLabel: string;
  secondButtonHref: string;
}

export interface WhyContent {
  eyebrow: string;
  title: string;
  titleAccent: string;
  text: string;
  image: string;
  imageAlt: string;
  captionSmall: string;
  captionTitle: string;
  items: { icon: string; title: string; text: string }[];
  /** Empty shows the automatic numbers (packages, destinations, offices, support). */
  stats: { value: string; label: string }[];
}

export const WHY_DEFAULTS: WhyContent = {
  eyebrow: "Why Balaji Diyo",
  title: "Travel with",
  titleAccent: "devotion & care",
  text: "A Nepal-based team that plans the route, the timings and the support,\nfrom your first enquiry to the day you return.",
  image: "/design/kailash-scene.jpg",
  imageAlt: "Mount Kailash at sunrise",
  captionSmall: "Since day one",
  captionTitle: "Pilgrimage planned with care",
  items: [
    { icon: "diya", title: "Pilgrimage Specialists", text: "Rituals, darshan timings and elder-friendly pacing planned by people who understand yatra." },
    { icon: "heli", title: "Helicopter Yatra", text: "Dedicated Kailash Mansarovar organizer with scheduled full-moon and regular departures." },
    { icon: "handshake", title: "Nepal DMC · B2B", text: "Partner portal with special rates, booking requests and history for travel agents." },
    { icon: "shield", title: "Safe & Supported", text: "Experienced guides, acclimatisation planning and 24/7 trip support." },
  ],
  stats: [],
};

export const BLESSING_DEFAULTS: SplitContent = {
  eyebrow: "Om Namah Shivaya",
  title: "Every journey begins with",
  titleAccent: "a blessing",
  text: "We organise yatras the way we would want our own family to travel – with prayer, patience and care. From the first call to the final darshan, the Balaji Diyo team walks beside you.",
  points: [{ text: "Kailash Mansarovar organizer" }, { text: "Ritual-aware, elder-friendly planning" }, { text: "Support in Nepal and India" }],
  buttonLabel: "Know Our Story",
  buttonHref: "/about-us",
  image: "/design/blessing.jpg",
  imageAlt: "Blessings of Lord Shiva with Mount Kailash behind",
};

export const PARTNERS_DEFAULTS: PartnersContent = {
  eyebrow: "Nepal DMC · B2B Deal",
  title: "Hand in hand with",
  titleAccent: "travel partners",
  text: "Travel agents and tour operators get partner-specific pricing, booking requests and a full booking history in our B2B portal – so devotion reaches more pilgrims, together.",
  points: [{ text: "Partner-only package rates" }, { text: "Admin-approved partner accounts" }, { text: "Booking requests and history" }],
  buttonLabel: "Open B2B Portal",
  buttonHref: "/b2b",
  secondButtonLabel: "Talk to our partner desk",
  secondButtonHref: "/company/partner-with-us",
  image: "/design/shiva-handshake.jpg",
  imageAlt: "Om Namah Shivaya – partnership handshake",
};

export interface HeroContent {
  badge: string;
  headlineLine1: string;
  headlineLine2: string;
  description: string;
  popularLabel: string;
  /** A link left empty opens the Kailash yatra package. */
  links: { label: string; href: string }[];
  logo: string;
  /** Background photos, shown as a slider. Empty keeps the design's Kailash photo. The Wikimedia ones are credited in the photo gallery. */
  images: { image: string }[];
}

export interface HeadingContent {
  eyebrow: string;
  title: string;
  titleAccent: string;
}

export const HERO_DEFAULTS: HeroContent = {
  badge: "Nepal DMC | B2B Deal",
  headlineLine1: "Where devotion",
  headlineLine2: "becomes a journey",
  description: "A Pilgrimage Travel Makes Your Mind And Soul Light.",
  popularLabel: "Popular:",
  links: [
    { label: "Kailash Yatra 2027", href: "" },
    { label: "Treks", href: "/trekking" },
    { label: "Pilgrimage tours", href: "/tours" },
    { label: "Expeditions", href: "/expedition" },
  ],
  logo: "/design/logo-t2.png",
  images: [
    { image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Mount_Kailash_Houth_Face_View_2026.jpg/1920px-Mount_Kailash_Houth_Face_View_2026.jpg" },
    { image: "/design/kailash-scene.jpg" },
    { image: "/design/hero-annapurna.jpg" },
    { image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c6/Everest%2C_Nuptse%2C_Khumbu_Glacier%2C_Nepal%2C_Himalayas.jpg/1280px-Everest%2C_Nuptse%2C_Khumbu_Glacier%2C_Nepal%2C_Himalayas.jpg" },
  ],
};

export const MARQUEE_DEFAULTS: { items: { text: string }[] } = {
  items: [
    { text: "Nepal DMC" },
    { text: "B2B Deal" },
    { text: "Kailash Mansarovar Organizer" },
    { text: "Pilgrimage Travel" },
    { text: "Trekking" },
    { text: "Expeditions" },
    { text: "जहाँ भक्ति, वहाँ हम" },
  ],
};

export const SACRED_DEFAULTS: { eyebrow: string } = {
  eyebrow: "Sacred Journey, Beyond Borders",
};

export const FEATURED_DEFAULTS: HeadingContent & { text: string; buttonLabel: string; buttonHref: string; count: number } = {
  eyebrow: "Featured Packages",
  title: "Journeys that",
  titleAccent: "light the soul",
  text: "Pilgrimage, trekking and expedition packages handpicked by our Nepal DMC team.",
  buttonLabel: "View All Packages →",
  buttonHref: "/packages",
  count: 6,
};

export const DESTINATIONS_DEFAULTS: HeadingContent & { text: string; buttonLabel: string; buttonHref: string } = {
  eyebrow: "Destinations",
  title: "Sacred places,",
  titleAccent: "rotating before you",
  text: "Hover to pause – tap any destination to explore.",
  buttonLabel: "All Destinations",
  buttonHref: "/destinations",
};

export const REVIEWS_DEFAULTS: HeadingContent & { count: number } = {
  eyebrow: "Testimonials",
  title: "Voices of our",
  titleAccent: "travellers",
  count: 6,
};

export const BLOG_DEFAULTS: HeadingContent & { count: number } = {
  eyebrow: "From the Blog",
  title: "Travel",
  titleAccent: "stories & tips",
  count: 3,
};

export const iconName = (value: string): IconName => (Object.hasOwn(ICONS, value) ? (value as IconName) : "diya");

export const ASSOCIATED_DEFAULTS: { title: string; partners: { name: string; src: string; href?: string }[] } = {
  title: "We're Associated With",
  partners: [
    { name: "Nepal Government", src: "/images/associate/nepal-goverment-logo.svg" },
    { name: "Nepal Mountaineering Association", src: "/images/associate/nma-logo.svg" },
    { name: "Nepal Tourism Board", src: "/images/associate/ntb-logo.svg" },
    { name: "Trekking Agencies' Association of Nepal (TAAN)", src: "/images/associate/taan-logo.svg" },
    { name: "Kathmandu Environmental Education Project (KEEP)", src: "/images/associate/keep-logo.svg" },
  ],
};
