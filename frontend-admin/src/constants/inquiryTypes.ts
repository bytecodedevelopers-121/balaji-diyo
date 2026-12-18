/** Kinds of inquiry the website sends to the contact-messages endpoint, grouped for the admin sidebar. */
export interface InquiryTypeDef {
  /** URL segment: /inquiries/:slug */
  slug: string;
  label: string;
  /** Values of the message `type` field that belong to this group. */
  types: string[];
}

// Three groups; the other message types are folded into them so nothing disappears from the list.
export const INQUIRY_TYPES: InquiryTypeDef[] = [
  { slug: "trip-enquiry", label: "Trip Inquiry", types: ["trip-enquiry", "plan-your-trip", "plan-with-us", "customize-trip"] },
  { slug: "partnership", label: "Partnership", types: ["partner-brand", "partner-creator", "partner-agency", "affiliate"] },
  { slug: "general", label: "General", types: ["general", "feedback"] },
];

export const getInquiryType = (slug?: string) => INQUIRY_TYPES.find((t) => t.slug === slug);
