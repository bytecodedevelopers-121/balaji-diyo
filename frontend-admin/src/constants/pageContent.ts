import type { FieldDef, PageDef, SectionDef } from "@/types/page-content";
import { aboutPage } from "./aboutPage";

/**
 * Which pages the page-content CMS edits, and the fields of each section.
 * Only pages the website actually reads from the CMS are listed here.
 */

/** Platforms with their own coloured icon; any other name still shows a neutral link icon. */
const SOCIAL_PLATFORMS = ["Facebook", "X", "Instagram", "LinkedIn", "YouTube", "Pinterest", "TikTok", "WhatsApp", "Telegram"];

const text = (key: string, label: string, hint?: string): FieldDef => ({ key, label, kind: "text", hint });
const area = (key: string, label: string, hint?: string): FieldDef => ({ key, label, kind: "textarea", hint });
const rich = (key: string, label: string, hint?: string): FieldDef => ({ key, label, kind: "richtext", hint });

const SEO: SectionDef = {
  key: "seo",
  title: "Search & browser title",
  description: "The page title and description shown in Google results and browser tabs.",
  fields: [text("title", "Page title"), area("description", "Meta description")],
};

/** A text page: one rich-text body. When empty, the website shows its built-in draft text. */
const proseDef = (key: string, title: string, path: string): PageDef => ({
  key,
  title,
  description: `The whole text of the ${title} page, written in the text editor.`,
  path,
  sections: [
    {
      key: "content",
      title: "Page text",
      description: "The full text with headings, bold, lists and links. Leave empty to keep the built-in draft.",
      fields: [rich("body", "Page text")],
    },
  ],
});

/** What the Gallery and Blog pages show until an admin saves something (same as frontend/src/features/page-content/*-defaults.json). */
const GALLERY_COPY = {
  "seo": {
    "title": "Photo Gallery",
    "description": "Temples, lakes, jungles and Himalayan trails."
  },
  "hero": {
    "title": "Photo Gallery",
    "subtitle": "Temples, lakes, jungles and Himalayan trails from the journeys we run.",
    "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Tengboche-74-Lhotse_und_Ama_Dablam-2007-gje.jpg/1920px-Tengboche-74-Lhotse_und_Ama_Dablam-2007-gje.jpg"
  }
};
/** What every trip page's "Add-ons & Options" box says until an admin saves something (same as frontend/src/features/page-content/trip-defaults.ts). */
const TRIP_COPY = {
  reviewPlatforms: {
    platforms: [
      { title: "Tripadvisor", rating: "5.0", href: "" },
      { title: "Facebook", rating: "4.9", href: "" },
      { title: "Google", rating: "5.0", href: "" },
      { title: "Trustpilot", rating: "5.0", href: "" },
    ],
  },
  addons: {
    title: "Options: How would you like to experience this trip?",
    body: [
      "<p><strong>Are you a solo traveller joining a group trek and want to have a private room?</strong></p>",
      "<ul><li>A solo traveller will be paired with another traveller when joining the group trek. We guarantee a single room in Kathmandu and most of the accommodation during the trek. Please select ‘Single room’ at checkout time if you want to have a private room.</li></ul>",
      "<p><strong>Small Group Trek:</strong> We have fixed dates to join the <strong>small group trek</strong>. The group size ranges from 1 to 12 pax. Please select a date and book on your preferred date.</p>",
      "<p><strong>Solo Private Trek:</strong> We organize a <strong>solo private trek</strong>, available on any date of the year. You can choose any of the fixed dates or check availability if the given date is not suitable for you. Additional costs apply to do a solo trek. Please select the Solo Private Trek option at checkout if you prefer this option.</p>",
      "<p><strong>Private Trek:</strong> If you are two or more and want to do a <strong>private trek</strong>, an additional fee applies. Please tick to make it private at checkout time, or check availability. This type of trip is available on any date of the year.</p>",
    ].join(""),
  },
};

const BLOG_COPY = {
  "seo": {
    "title": "Nepal Travel Blog",
    "description": "Trekking guides, route and weather tips, costs, permits and packing lists for Nepal from the Balaji Diyo team."
  },
  "hero": {
    "title": "Blog",
    "subtitle": "Travel stories, yatra guides and trekking tips.",
    "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Mount_Kailash_Houth_Face_View_2026.jpg/1920px-Mount_Kailash_Houth_Face_View_2026.jpg"
  }
};

/** Same as frontend/src/features/page-content/reviews-defaults.json. */
const REVIEWS_COPY = {
  "seo": {
    "title": "Testimonials",
    "description": "Reviews and travel experiences from our guests."
  },
  "hero": {
    "title": "Testimonials",
    "subtitle": "Reviews, ratings and travel experiences.",
    "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Nagarkot_Himalayas.jpg/1920px-Nagarkot_Himalayas.jpg"
  }
};

/** Same as frontend/src/features/page-content/packages-defaults.json. */
const PACKAGES_COPY = {
  "seo": { "title": "All Packages", "description": "Tours, treks and expeditions." },
  "hero": {
    "title": "All Packages",
    "subtitle": "Pilgrimage tours, treks and expeditions in one place.",
    "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Nagarkot_Himalayas.jpg/1920px-Nagarkot_Himalayas.jpg"
  }
};

/** Same as the seo and hero of frontend/src/features/page-content/team-defaults.json. */
const TEAM_COPY = {
  "seo": {"title":"Our Team","description":"Know the heroes who work behind the scenes and make things happen on the ground to give you a remarkable travel story."},
  "hero": {"title":"Our Team","subtitle":"Know the heroes who work behind the scenes and make things happen on the ground to give you a remarkable travel story.","image":"/images/team/hero.jpg"}
};

/** Same as frontend/src/features/page-content/{tours,trekking,expedition}-defaults.json. */
const TOURS_COPY = {
  "seo": { "title": "Tours", "description": "Pilgrimage, heritage and leisure journeys across Nepal and the Kailash region." },
  "hero": { "title": "Tours", "subtitle": "Pilgrimage, heritage and leisure journeys across Nepal and the Kailash region.", "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Nagarkot_Himalayas.jpg/1920px-Nagarkot_Himalayas.jpg" }
};

const TREKKING_COPY = {
  "seo": { "title": "Trekking", "description": "Himalayan trails from gentle teahouse walks to high-altitude circuits." },
  "hero": { "title": "Trekking", "subtitle": "Himalayan trails from gentle teahouse walks to high-altitude circuits.", "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Nagarkot_Himalayas.jpg/1920px-Nagarkot_Himalayas.jpg" }
};

const EXPEDITION_COPY = {
  "seo": { "title": "Expedition", "description": "Guided peak climbing and mountaineering with expert Sherpa teams." },
  "hero": { "title": "Expedition", "subtitle": "Guided peak climbing and mountaineering with expert Sherpa teams.", "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Nagarkot_Himalayas.jpg/1920px-Nagarkot_Himalayas.jpg" }
};

/** Same as frontend/src/features/page-content/destinations-defaults.json. */
const DESTINATIONS_COPY = {
  "seo": {
    "title": "Destinations",
    "description": "Sacred cities, Himalayan valleys and jungle trails."
  },
  "hero": {
    "title": "Destinations",
    "subtitle": "Sacred cities, Himalayan valleys and jungle trails.",
    "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Nagarkot_Himalayas.jpg/1920px-Nagarkot_Himalayas.jpg"
  },
  "grid": {
    "eyebrow": "Where we travel",
    "title": "Sacred places &",
    "titleAccent": "Himalayan trails",
    "text": "Pick a destination to see every pilgrimage tour, trek and holiday we run there.",
    "buttonLabel": "Explore"
  }
};

/** Gallery, Blog and Destinations: the photo banner at the top, plus the search title. */
const listingDef = (key: string, title: string, path: string, copy: { seo: { title: string; description: string }; hero: { title: string; subtitle: string; image: string } }): PageDef => ({
  key,
  title,
  description: `The photo banner at the top of the ${title.replace(" Page", "")} page.`,
  path,
  sections: [
    {
      ...SEO,
      fields: [
        { ...text("title", "Page title"), defaultValue: copy.seo.title },
        { ...area("description", "Meta description"), defaultValue: copy.seo.description },
      ],
    },
    {
      key: "hero",
      title: "Top banner",
      description: "Heading, short line and background photo. Switching the section off keeps the heading but removes the photo.",
      fields: [
        { ...text("title", "Heading"), defaultValue: copy.hero.title },
        { ...area("subtitle", "Short line under the heading", "Leave empty to show no line."), defaultValue: copy.hero.subtitle },
        { key: "image", label: "Background photo", kind: "image", hint: "A wide landscape photo works best. Removing it brings back the original one.", defaultValue: copy.hero.image },
      ],
    },
  ],
});

const WHY_ICONS = ["target", "eye", "history", "diya", "heli", "handshake", "shield", "clock", "mountain", "pin", "bolt", "phone", "mail", "camera", "users", "image", "moon"];

/** The website's built-in copy (frontend `design/home-content.ts`), so the editor starts from what is live. */
const HOME_COPY = {
  "hero": {
    "badge": "Nepal DMC | B2B Deal",
    "headlineLine1": "Where devotion",
    "headlineLine2": "becomes a journey",
    "description": "A Pilgrimage Travel Makes Your Mind And Soul Light.",
    "popularLabel": "Popular:",
    "links": [
      {
        "label": "Kailash Yatra 2027",
        "href": ""
      },
      {
        "label": "Treks",
        "href": "/trekking"
      },
      {
        "label": "Pilgrimage tours",
        "href": "/tours"
      },
      {
        "label": "Expeditions",
        "href": "/expedition"
      }
    ],
    "logo": "/design/logo-t2.png",
    "images": [
      { "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Mount_Kailash_Houth_Face_View_2026.jpg/1920px-Mount_Kailash_Houth_Face_View_2026.jpg" },
      { "image": "/design/kailash-scene.jpg" },
      { "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Tengboche-74-Lhotse_und_Ama_Dablam-2007-gje.jpg/1920px-Tengboche-74-Lhotse_und_Ama_Dablam-2007-gje.jpg" },
      { "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c6/Everest%2C_Nuptse%2C_Khumbu_Glacier%2C_Nepal%2C_Himalayas.jpg/1280px-Everest%2C_Nuptse%2C_Khumbu_Glacier%2C_Nepal%2C_Himalayas.jpg" }
    ]
  },
  "marquee": {
    "items": [
      {
        "text": "Nepal DMC"
      },
      {
        "text": "B2B Deal"
      },
      {
        "text": "Kailash Mansarovar Organizer"
      },
      {
        "text": "Pilgrimage Travel"
      },
      {
        "text": "Trekking"
      },
      {
        "text": "Expeditions"
      },
      {
        "text": "जहाँ भक्ति, वहाँ हम"
      }
    ]
  },
  "sacred": {
    "eyebrow": "Sacred Journey, Beyond Borders"
  },
  "featured": {
    "eyebrow": "Featured Packages",
    "title": "Journeys that",
    "titleAccent": "light the soul",
    "text": "Pilgrimage, trekking and expedition packages handpicked by our Nepal DMC team.",
    "buttonLabel": "View All Packages →",
    "buttonHref": "/packages",
    "count": 6
  },
  "destinations": {
    "eyebrow": "Destinations",
    "title": "Sacred places,",
    "titleAccent": "rotating before you",
    "text": "Hover to pause – tap any destination to explore.",
    "buttonLabel": "All Destinations",
    "buttonHref": "/destinations"
  },
  "why": {
    "eyebrow": "Why Balaji Diyo",
    "title": "Travel with",
    "titleAccent": "devotion & care",
    "text": "A Nepal-based team that plans the route, the timings and the support,\nfrom your first enquiry to the day you return.",
    "image": "/design/kailash-scene.jpg",
    "imageAlt": "Mount Kailash at sunrise",
    "captionSmall": "Since day one",
    "captionTitle": "Pilgrimage planned with care",
    "items": [
      {
        "icon": "diya",
        "title": "Pilgrimage Specialists",
        "text": "Rituals, darshan timings and elder-friendly pacing planned by people who understand yatra."
      },
      {
        "icon": "heli",
        "title": "Helicopter Yatra",
        "text": "Dedicated Kailash Mansarovar organizer with scheduled full-moon and regular departures."
      },
      {
        "icon": "handshake",
        "title": "Nepal DMC · B2B",
        "text": "Partner portal with special rates, booking requests and history for travel agents."
      },
      {
        "icon": "shield",
        "title": "Safe & Supported",
        "text": "Experienced guides, acclimatisation planning and 24/7 trip support."
      }
    ],
    "stats": []
  },
  "reviews": {
    "eyebrow": "Testimonials",
    "title": "Voices of our",
    "titleAccent": "travellers",
    "count": 3
  },
  "blog": {
    "eyebrow": "From the Blog",
    "title": "Travel",
    "titleAccent": "stories & tips",
    "count": 3
  },
  "blessing": {
    "eyebrow": "Om Namah Shivaya",
    "title": "Every journey begins with",
    "titleAccent": "a blessing",
    "text": "We organise yatras the way we would want our own family to travel – with prayer, patience and care. From the first call to the final darshan, the Balaji Diyo team walks beside you.",
    "points": [
      {
        "text": "Kailash Mansarovar organizer"
      },
      {
        "text": "Ritual-aware, elder-friendly planning"
      },
      {
        "text": "Support in Nepal and India"
      }
    ],
    "buttonLabel": "Know Our Story",
    "buttonHref": "/about-us",
    "image": "/design/blessing.jpg",
    "imageAlt": "Blessings of Lord Shiva with Mount Kailash behind"
  },
  "associatedWith": {
    "title": "We're Associated With",
    "partners": [
      { "name": "Nepal Government", "src": "/images/associate/nepal-goverment-logo.svg" },
      { "name": "Nepal Mountaineering Association", "src": "/images/associate/nma-logo.svg" },
      { "name": "Nepal Tourism Board", "src": "/images/associate/ntb-logo.svg" },
      { "name": "Trekking Agencies' Association of Nepal (TAAN)", "src": "/images/associate/taan-logo.svg" },
      { "name": "Kathmandu Environmental Education Project (KEEP)", "src": "/images/associate/keep-logo.svg" }
    ]
  },
  "partners": {
    "eyebrow": "Nepal DMC · B2B Deal",
    "title": "Hand in hand with",
    "titleAccent": "travel partners",
    "text": "Travel agents and tour operators get partner-specific pricing, booking requests and a full booking history in our B2B portal – so devotion reaches more pilgrims, together.",
    "points": [
      {
        "text": "Partner-only package rates"
      },
      {
        "text": "Admin-approved partner accounts"
      },
      {
        "text": "Booking requests and history"
      }
    ],
    "buttonLabel": "Open B2B Portal",
    "buttonHref": "/b2b",
    "secondButtonLabel": "Talk to our partner desk",
    "secondButtonHref": "/company/partner-with-us",
    "image": "/design/shiva-handshake.jpg",
    "imageAlt": "Om Namah Shivaya – partnership handshake"
  }
};

const HOME_PAGE: PageDef = {
  key: "home",
  title: "Home Page",
  description: "Every section of the home page, from the top photo to the travel partners block.",
  path: "/",
  sections: [
    {
      key: "hero",
      title: "Hero (top of the page)",
      description: "Sliding photos, headline, short line, popular links and logo.",
      fields: [
        { key: "badge", label: "Small heading", kind: "text", defaultValue: HOME_COPY.hero.badge },
        { key: "headlineLine1", label: "Headline – first line", kind: "text", defaultValue: HOME_COPY.hero.headlineLine1 },
        { key: "headlineLine2", label: "Headline – highlighted second line", kind: "text", defaultValue: HOME_COPY.hero.headlineLine2 },
        { key: "description", label: "Short line under the headline", kind: "textarea", defaultValue: HOME_COPY.hero.description },
        { key: "popularLabel", label: "Label before the links", kind: "text", defaultValue: HOME_COPY.hero.popularLabel },
        { key: "links", label: "Popular links", kind: "list", hint: "A link left empty opens the Kailash yatra package.", itemLabel: "link", itemFields: [text("label", "Text"), { key: "href", label: "Link", kind: "url" }], defaultValue: HOME_COPY.hero.links },
        { key: "logo", label: "Logo on the right", kind: "image", hint: "Removing it brings back the original one.", defaultValue: HOME_COPY.hero.logo },
        { key: "images", label: "Background photos (slider)", kind: "list", hint: "Add as many photos as you like; they slide one after another. With none, the Kailash photo stays.", itemLabel: "photo", itemFields: [{ key: "image", label: "Photo", kind: "image" }], defaultValue: HOME_COPY.hero.images },
      ],
    },
    {
      key: "marquee",
      title: "Moving text strip",
      description: "The words that scroll under the hero.",
      fields: [
        { key: "items", label: "Words", kind: "list", itemLabel: "word", itemFields: [text("text", "Text")], defaultValue: HOME_COPY.marquee.items },
      ],
    },
    {
      key: "sacred",
      title: "Sacred Journey slider",
      description: "Small heading of the slider. Packages are chosen with the “Sacred Journey” tick in each package.",
      fields: [
        { key: "eyebrow", label: "Small heading", kind: "text", defaultValue: HOME_COPY.sacred.eyebrow },
      ],
    },
    {
      key: "featured",
      title: "Featured packages",
      description: "Heading, button and how many packages to show. The cards come from your packages.",
      fields: [
        { key: "eyebrow", label: "Small heading", kind: "text", defaultValue: HOME_COPY.featured.eyebrow },
        { key: "title", label: "Heading", kind: "text", defaultValue: HOME_COPY.featured.title },
        { key: "titleAccent", label: "Heading – highlighted words", kind: "text", defaultValue: HOME_COPY.featured.titleAccent },
        { key: "text", label: "Paragraph", kind: "textarea", defaultValue: HOME_COPY.featured.text },
        { key: "count", label: "Number of packages", kind: "number", defaultValue: HOME_COPY.featured.count },
        { key: "buttonLabel", label: "Button text", kind: "text", hint: "Leave empty to hide the button.", defaultValue: HOME_COPY.featured.buttonLabel },
        { key: "buttonHref", label: "Button link", kind: "url", defaultValue: HOME_COPY.featured.buttonHref },
      ],
    },
    {
      key: "destinations",
      title: "Destinations slider",
      description: "Heading and button around the rotating destination cards.",
      fields: [
        { key: "eyebrow", label: "Small heading", kind: "text", defaultValue: HOME_COPY.destinations.eyebrow },
        { key: "title", label: "Heading", kind: "text", defaultValue: HOME_COPY.destinations.title },
        { key: "titleAccent", label: "Heading – highlighted words", kind: "text", defaultValue: HOME_COPY.destinations.titleAccent },
        { key: "text", label: "Paragraph", kind: "textarea", defaultValue: HOME_COPY.destinations.text },
        { key: "buttonLabel", label: "Button text", kind: "text", hint: "Leave empty to hide the button.", defaultValue: HOME_COPY.destinations.buttonLabel },
        { key: "buttonHref", label: "Button link", kind: "url", defaultValue: HOME_COPY.destinations.buttonHref },
      ],
    },
    {
      key: "why",
      title: "Why Balaji Diyo",
      description: "Photo with numbers, heading and the list of reasons.",
      fields: [
        { key: "eyebrow", label: "Small heading", kind: "text", defaultValue: HOME_COPY.why.eyebrow },
        { key: "title", label: "Heading", kind: "text", defaultValue: HOME_COPY.why.title },
        { key: "titleAccent", label: "Heading – highlighted words", kind: "text", defaultValue: HOME_COPY.why.titleAccent },
        { key: "text", label: "Paragraph", kind: "textarea", defaultValue: HOME_COPY.why.text },
        { key: "image", label: "Photo", kind: "image", hint: "Removing the photo brings back the original one.", defaultValue: HOME_COPY.why.image },
        { key: "imageAlt", label: "Photo description", kind: "text", defaultValue: HOME_COPY.why.imageAlt },
        { key: "captionSmall", label: "Photo caption – small line", kind: "text", defaultValue: HOME_COPY.why.captionSmall },
        { key: "captionTitle", label: "Photo caption – title", kind: "text", defaultValue: HOME_COPY.why.captionTitle },
        { key: "items", label: "Reasons", kind: "list", itemLabel: "reason", itemFields: [{ key: "icon", label: "Icon", kind: "select", options: WHY_ICONS }, text("title", "Title"), area("text", "Text")], defaultValue: HOME_COPY.why.items },
        { key: "stats", label: "Numbers on the photo", kind: "list", hint: "Leave empty to show the automatic numbers: packages, destinations, offices and support.", itemLabel: "number", itemFields: [text("value", "Number"), text("label", "Label")] },
      ],
    },
    {
      key: "reviews",
      title: "Testimonials",
      description: "Heading and how many reviews to show. The reviews come from Testimonials.",
      fields: [
        { key: "eyebrow", label: "Small heading", kind: "text", defaultValue: HOME_COPY.reviews.eyebrow },
        { key: "title", label: "Heading", kind: "text", defaultValue: HOME_COPY.reviews.title },
        { key: "titleAccent", label: "Heading – highlighted words", kind: "text", defaultValue: HOME_COPY.reviews.titleAccent },
        { key: "count", label: "Number of reviews", kind: "number", defaultValue: HOME_COPY.reviews.count },
      ],
    },
    {
      key: "blog",
      title: "From the blog",
      description: "Heading and how many posts to show. The posts come from Blogs.",
      fields: [
        { key: "eyebrow", label: "Small heading", kind: "text", defaultValue: HOME_COPY.blog.eyebrow },
        { key: "title", label: "Heading", kind: "text", defaultValue: HOME_COPY.blog.title },
        { key: "titleAccent", label: "Heading – highlighted words", kind: "text", defaultValue: HOME_COPY.blog.titleAccent },
        { key: "count", label: "Number of posts", kind: "number", defaultValue: HOME_COPY.blog.count },
      ],
    },
    {
      key: "blessing",
      title: "Every journey begins with a blessing",
      description: "Photo, text, bullet points and one button.",
      fields: [
        { key: "eyebrow", label: "Small heading", kind: "text", defaultValue: HOME_COPY.blessing.eyebrow },
        { key: "title", label: "Heading", kind: "text", defaultValue: HOME_COPY.blessing.title },
        { key: "titleAccent", label: "Heading – highlighted words", kind: "text", defaultValue: HOME_COPY.blessing.titleAccent },
        { key: "text", label: "Paragraph", kind: "textarea", defaultValue: HOME_COPY.blessing.text },
        { key: "points", label: "Bullet points", kind: "list", itemLabel: "point", itemFields: [text("text", "Text")], defaultValue: HOME_COPY.blessing.points },
        { key: "buttonLabel", label: "Button text", kind: "text", hint: "Leave empty to hide the button.", defaultValue: HOME_COPY.blessing.buttonLabel },
        { key: "buttonHref", label: "Button link", kind: "url", defaultValue: HOME_COPY.blessing.buttonHref },
        { key: "image", label: "Photo", kind: "image", hint: "Removing the photo brings back the original one.", defaultValue: HOME_COPY.blessing.image },
        { key: "imageAlt", label: "Photo description", kind: "text", defaultValue: HOME_COPY.blessing.imageAlt },
      ],
    },
    {
      key: "partners",
      title: "Hand in hand with travel partners",
      description: "Text, bullet points, two buttons and a photo.",
      fields: [
        { key: "eyebrow", label: "Small heading", kind: "text", defaultValue: HOME_COPY.partners.eyebrow },
        { key: "title", label: "Heading", kind: "text", defaultValue: HOME_COPY.partners.title },
        { key: "titleAccent", label: "Heading – highlighted words", kind: "text", defaultValue: HOME_COPY.partners.titleAccent },
        { key: "text", label: "Paragraph", kind: "textarea", defaultValue: HOME_COPY.partners.text },
        { key: "points", label: "Bullet points", kind: "list", itemLabel: "point", itemFields: [text("text", "Text")], defaultValue: HOME_COPY.partners.points },
        { key: "buttonLabel", label: "Button text", kind: "text", hint: "Leave empty to hide the button.", defaultValue: HOME_COPY.partners.buttonLabel },
        { key: "buttonHref", label: "Button link", kind: "url", defaultValue: HOME_COPY.partners.buttonHref },
        { key: "secondButtonLabel", label: "Second button text", kind: "text", hint: "Leave empty to hide the button.", defaultValue: HOME_COPY.partners.secondButtonLabel },
        { key: "secondButtonHref", label: "Second button link", kind: "url", defaultValue: HOME_COPY.partners.secondButtonHref },
        { key: "image", label: "Photo", kind: "image", hint: "Removing the photo brings back the original one.", defaultValue: HOME_COPY.partners.image },
        { key: "imageAlt", label: "Photo description", kind: "text", defaultValue: HOME_COPY.partners.imageAlt },
      ],
    },
    {
      key: "associatedWith",
      title: "We're Associated With",
      description: "The heading and the row of partner logos near the bottom of the home page.",
      fields: [
        { key: "title", label: "Heading", kind: "text", defaultValue: HOME_COPY.associatedWith.title },
        {
          key: "partners",
          label: "Logos",
          kind: "list",
          hint: "Upload a logo for each organisation; add or remove rows as needed.",
          itemLabel: "logo",
          itemFields: [text("name", "Name"), { key: "src", label: "Logo", kind: "image" }, { key: "href", label: "Link", kind: "url", hint: "Opens when the logo is clicked. Leave empty for no link." }],
          defaultValue: HOME_COPY.associatedWith.partners,
        },
      ],
    },
  ],
};

export const PAGE_DEFS: PageDef[] = [
  HOME_PAGE,
  aboutPage(WHY_ICONS),
  {
    key: "site",
    title: "Social media links",
    description: "Social media links shown in the footer and on the Contact page.",
    path: "/contact",
    sections: [
      {
        key: "social",
        title: "Social media links",
        description: "Add, remove and reorder the icons shown in the footer and Contact page. Links without a platform or address are ignored.",
        fields: [
          {
            key: "links",
            label: "Social links",
            kind: "list",
            itemLabel: "link",
            itemFields: [
              { key: "label", label: "Platform", kind: "select", options: SOCIAL_PLATFORMS },
              { key: "href", label: "Profile address", kind: "url", hint: "The full https:// address of your profile or page." },
            ],
          },
        ],
      },
    ],
  },
  {
    key: "legal",
    title: "Legal Documents",
    description: "Statement text and group headings. The scanned certificates are managed under Company Documents in the sidebar.",
    path: "/company/legal-documents",
    sections: [
      SEO,
      {
        key: "intro",
        title: "Heading & statement",
        description: "Page heading, the registration statement and the highlighted note.",
        fields: [text("title", "Page heading"), rich("body", "Registration statement"), area("note", "Highlighted note")],
      },
      {
        key: "groups",
        title: "Document group headings",
        description: "Headings above the two groups of certificates.",
        fields: [text("legalTitle", "First group heading"), text("associationsTitle", "Second group heading")],
      },
    ],
  },
  listingDef("gallery", "Gallery Page", "/gallery", GALLERY_COPY),
  listingDef("blog", "Blog Page", "/blog", BLOG_COPY),
  listingDef("reviews", "Testimonials Page", "/reviews", REVIEWS_COPY),
  listingDef("packages", "Packages Page", "/packages", PACKAGES_COPY),
  listingDef("team", "Team Page", "/company/team", TEAM_COPY),
  listingDef("tours", "Tours Page", "/tours", TOURS_COPY),
  listingDef("trekking", "Trekking Page", "/trekking", TREKKING_COPY),
  listingDef("expedition", "Expedition Page", "/expedition", EXPEDITION_COPY),
  (() => {
    const def = listingDef("destinations", "Destinations Page", "/destinations", DESTINATIONS_COPY);
    return {
      ...def,
      description: "The photo banner at the top of the Destinations page and the heading above the destination cards.",
      sections: [
        ...def.sections,
        {
          key: "grid",
          title: "Destination cards",
          description: "Heading and short intro above the destination cards. The cards themselves come from Travel → Destinations. Switching this section off hides the heading only.",
          fields: [
            { ...text("eyebrow", "Small heading", "Leave empty to show none."), defaultValue: DESTINATIONS_COPY.grid.eyebrow },
            { ...text("title", "Heading"), defaultValue: DESTINATIONS_COPY.grid.title },
            { ...text("titleAccent", "Heading – highlighted words", "Leave empty to show none."), defaultValue: DESTINATIONS_COPY.grid.titleAccent },
            { ...area("text", "Intro text", "Leave empty to show none."), defaultValue: DESTINATIONS_COPY.grid.text },
            { ...text("buttonLabel", "Card button text"), defaultValue: DESTINATIONS_COPY.grid.buttonLabel },
          ],
        },
      ],
    };
  })(),
  {
    key: "trip",
    title: "Trip Pages",
    description: "Text shared by every trip (package) page, such as the “Add-ons & Options” box.",
    path: "/trip/everest-base-camp-trek",
    sections: [
      {
        key: "reviewPlatforms",
        title: "Review platform badges",
        description: "The Tripadvisor / Facebook / Google / Trustpilot badges under each trip's reviews. Add the link to your own profile and the badge opens it when clicked.",
        fields: [
          {
            key: "platforms",
            label: "Platforms",
            kind: "list",
            hint: "Name is matched to the built-in logo (Tripadvisor, Facebook, Google, Trustpilot).",
            itemLabel: "platform",
            itemFields: [text("title", "Name"), text("rating", "Score (e.g. 4.9)"), { key: "href", label: "Link", kind: "url", hint: "Your profile page on that platform. Leave empty for no link." }],
            defaultValue: TRIP_COPY.reviewPlatforms.platforms,
          },
        ],
      },
      {
        key: "addons",
        title: "Add-ons & Options box",
        description:
          "Shown on every trip page above the package's optional add-ons. The add-ons and their prices are set per package in Packages → What's Included → Add-ons.",
        fields: [
          {
            ...text("title", "Heading", "Plain text shown as the heading of this box. Leave empty to show no heading."),
            defaultValue: TRIP_COPY.addons.title,
          },
          {
            ...rich("body", "Text", "Bold, lists and links are kept."),
            defaultValue: TRIP_COPY.addons.body,
          },
        ],
      },
    ],
  },
  proseDef("terms", "Terms and Conditions", "/company/terms-and-conditions"),
  proseDef("privacy", "Privacy Policy", "/company/privacy-policy"),
  proseDef("refund", "Refund Policy", "/company/refund-policy"),
];

/** Pages shown together under one card on the Page Content screen. */
export interface PageGroup {
  key: string;
  title: string;
  description: string;
  /** Keys of the PAGE_DEFS entries inside this group, in display order. */
  pages: string[];
}

export const PAGE_GROUPS: PageGroup[] = [
  {
    key: "company",
    title: "Company",
    description: "Legal Documents, Terms and Conditions, Privacy Policy and Refund Policy.",
    pages: ["legal", "terms", "privacy", "refund"],
  },
];

export const getPageGroup = (key: string) => PAGE_GROUPS.find((g) => g.key === key);
export const getGroupOfPage = (pageKey: string) => PAGE_GROUPS.find((g) => g.pages.includes(pageKey));

export const getPageDef = (key: string) => PAGE_DEFS.find((p) => p.key === key);
