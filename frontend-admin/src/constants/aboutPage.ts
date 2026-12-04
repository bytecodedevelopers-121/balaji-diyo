import type { FieldDef, PageDef } from "@/types/page-content";

/** The website's built-in copy (frontend `features/page-content/about-defaults.json`), so the editor starts from what is live. */
const COPY = {
  "seo": {
    "title": "About Us",
    "description": "Nepal DMC and Kailash Mansarovar organizer with offices in Nepal and India."
  },
  "hero": {
    "title": "About Us",
    "subtitle": "Pilgrimage travel that makes your mind and soul light.",
    "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/ManasarovarKailashPrayerFlags.jpg/1280px-ManasarovarKailashPrayerFlags.jpg",
    "imageAlt": "Prayer flags at Lake Mansarovar with Mount Kailash"
  },
  "who": {
    "eyebrow": "Who we are",
    "title": "Where devotion goes,",
    "titleAccent": "we go",
    "text": "Balaji Diyo Tours and Travels is a Nepal destination management company (DMC) and Kailash Mansarovar organizer, helping pilgrims and travellers across Nepal, Tibet and India. Our name carries the meaning of the diya – a small flame that lights a path.",
    "items": [
      {
        "icon": "target",
        "title": "Our Mission",
        "text": "To make sacred and adventure travel safe, accessible and deeply meaningful, with transparent service for guests and partners."
      },
      {
        "icon": "eye",
        "title": "Our Vision",
        "text": "To be the most trusted pilgrimage and Himalayan travel company in South Asia."
      },
      {
        "icon": "history",
        "title": "Our History",
        "text": "Started in Nepal with a focus on yatra and now serving travellers and trade partners from Nepal and India."
      }
    ],
    "image": "/design/d-trek.jpg",
    "imageAlt": "On the trail in the Himalaya"
  },
  "banner": {
    "title": "Leave the city behind; it’s time for a sacred journey",
    "text": "We design every itinerary to be unhurried, safe and spiritually meaningful, so you can focus on darshan and peace of mind.",
    "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/Annapurna_Base_Camp_%289%29.JPG/1280px-Annapurna_Base_Camp_%289%29.JPG",
    "imageAlt": "Annapurna from Base Camp",
    "videoUrl": ""
  },
  "stats": {
    "items": []
  },
  "why": {
    "eyebrow": "Why choose us",
    "title": "Faith is at the heart",
    "titleAccent": "of our work",
    "text": "A pilgrimage should feel like a blessing from the very first step. Our team plans around rituals, altitude and comfort for every guest.",
    "items": [
      {
        "icon": "mountain",
        "title": "Kailash Mansarovar Specialists",
        "text": "A dedicated organizer, with elder-friendly, ritual-aware planning."
      },
      {
        "icon": "users",
        "title": "Experienced Local Guides",
        "text": "Offices in Nepal and India, close to you before, during and after the journey."
      },
      {
        "icon": "shield",
        "title": "Transparent Support",
        "text": "Clear pricing and add-ons, a B2B partner program and 24/7 trip support."
      }
    ],
    "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2c/2023_January_night_aarti_at_Pashupatinath_Temple%2C_Kathmandu_02.jpg/1280px-2023_January_night_aarti_at_Pashupatinath_Temple%2C_Kathmandu_02.jpg",
    "imageAlt": "Evening aarti at Pashupatinath"
  },
  "photos": {
    "items": [
      {
        "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Boudha_Stupa_2018_04.jpg/1280px-Boudha_Stupa_2018_04.jpg",
        "imageAlt": "Boudhanath Stupa"
      },
      {
        "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fa/Muktinath_Temple_%281%29.jpg/1280px-Muktinath_Temple_%281%29.jpg",
        "imageAlt": "Muktinath Temple"
      },
      {
        "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1f/Pashupatinath_Temple-2020.jpg/1280px-Pashupatinath_Temple-2020.jpg",
        "imageAlt": "Pashupatinath Temple, Kathmandu"
      },
      {
        "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/11/Pokhara%2C_Phewa_Lake%2C_Nepal.jpg/1280px-Pokhara%2C_Phewa_Lake%2C_Nepal.jpg",
        "imageAlt": "Phewa Lake, Pokhara"
      },
      {
        "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/Namche_Bazaar_from_above%2C_Nepal.jpg/1280px-Namche_Bazaar_from_above%2C_Nepal.jpg",
        "imageAlt": "Namche Bazaar"
      },
      {
        "image": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/Mayadevi_Temple_Lumbini_front_view.jpg/1280px-Mayadevi_Temple_Lumbini_front_view.jpg",
        "imageAlt": "Mayadevi Temple, Lumbini"
      }
    ]
  },
  "cta": {
    "title": "Plan your sacred journey with us",
    "text": "Tell us your dates and group size – we reply with a tailored itinerary.",
    "buttonLabel": "Send Inquiry",
    "buttonHref": "/inquiry",
    "secondButtonLabel": "Contact Us",
    "secondButtonHref": "/contact"
  }
};

type Section = keyof typeof COPY;

const field = (section: Section, key: string, label: string, kind: FieldDef["kind"] = "text", extra: Partial<FieldDef> = {}): FieldDef => ({
  key,
  label,
  kind,
  defaultValue: (COPY[section] as Record<string, unknown>)[key],
  ...extra,
});

const photo = (section: Section): FieldDef[] => [
  field(section, "image", "Photo", "image", { hint: "Removing the photo brings back the original one." }),
  field(section, "imageAlt", "Photo description"),
];

/** Heading, paragraph, list of points and a photo – used by two sections. */
const split = (section: "who" | "why", icons: string[]): FieldDef[] => [
  field(section, "eyebrow", "Small heading"),
  field(section, "title", "Heading"),
  field(section, "titleAccent", "Heading – highlighted words"),
  field(section, "text", "Paragraph", "textarea"),
  field(section, "items", "Points", "list", {
    itemLabel: "point",
    itemFields: [
      { key: "icon", label: "Icon", kind: "select", options: icons },
      { key: "title", label: "Title", kind: "text" },
      { key: "text", label: "Text", kind: "textarea" },
    ],
  }),
  ...photo(section),
];

export const aboutPage = (icons: string[]): PageDef => ({
  key: "about",
  title: "About Us",
  description: "Every section of the About Us page: photos, text, numbers and buttons.",
  path: "/about-us",
  sections: [
    {
      key: "seo",
      title: "Search & browser title",
      description: "The page title and description shown in Google results and browser tabs.",
      fields: [field("seo", "title", "Page title"), field("seo", "description", "Meta description", "textarea")],
    },
    {
      key: "hero",
      title: "Top banner",
      description: "The large photo with the page heading.",
      fields: [field("hero", "title", "Heading"), field("hero", "subtitle", "Short line", "textarea"), ...photo("hero")],
    },
    {
      key: "who",
      title: "Who we are",
      description: "Text, points and photo.",
      fields: split("who", icons),
    },
    {
      key: "banner",
      title: "Middle banner",
      description: "Dark photo with a heading, text and optional video button.",
      fields: [
        field("banner", "title", "Heading"),
        field("banner", "text", "Paragraph", "textarea"),
        ...photo("banner"),
        field("banner", "videoUrl", "Video link", "url", { hint: "A YouTube (or other) address. Leave empty to hide the play button." }),
      ],
    },
    {
      key: "stats",
      title: "Numbers",
      description: "The white box of numbers under the middle banner.",
      fields: [
        field("stats", "items", "Numbers", "list", {
          hint: "Leave empty to show the automatic numbers: packages, destinations, offices and support.",
          itemLabel: "number",
          itemFields: [
            { key: "value", label: "Number", kind: "text" },
            { key: "label", label: "Label", kind: "text" },
          ],
        }),
      ],
    },
    { key: "why", title: "Why choose us", description: "Photo, text and points.", fields: split("why", icons) },
    {
      key: "photos",
      title: "Photo row",
      description: "The row of square photos. Six fills one line on a computer.",
      fields: [
        field("photos", "items", "Photos", "list", {
          itemLabel: "photo",
          itemFields: [
            { key: "image", label: "Photo", kind: "image" },
            { key: "imageAlt", label: "Photo description", kind: "text" },
          ],
        }),
      ],
    },
    {
      key: "cta",
      title: "Inquiry banner (bottom)",
      description: "The closing banner with two buttons, on this page only.",
      fields: [
        field("cta", "title", "Heading"),
        field("cta", "text", "Paragraph", "textarea"),
        field("cta", "buttonLabel", "Button text", "text", { hint: "Leave empty to hide the button." }),
        field("cta", "buttonHref", "Button link", "url"),
        field("cta", "secondButtonLabel", "Second button text", "text", { hint: "Leave empty to hide the button." }),
        field("cta", "secondButtonHref", "Second button link", "url"),
      ],
    },
  ],
});
