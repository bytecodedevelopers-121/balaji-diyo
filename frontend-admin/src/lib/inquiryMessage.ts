export interface ParsedTraveller {
  name: string;
  country: string;
  phone: string;
  email: string;
}

export interface ParsedInquiryMessage {
  /** "Package", "Group departure", "Total price"… lines the website puts at the top of a trip enquiry. */
  details: { label: string; value: string }[];
  country: string;
  travellers: ParsedTraveller[];
  /** What the visitor actually wrote (empty when they left the box blank). */
  text: string;
}

const NO_MESSAGE = "No additional message provided.";

/**
 * Splits an enquiry's single message string back into its parts:
 *   Package: …            ┐ detail lines (until the first blank line)
 *   Total price: …        ┘
 *   Country: …            (the visitor's country)
 *   <their own message>
 *   Other travellers:     ┐ "Traveller 2: Name, Country: …, Phone: …, Email: …"
 *   Traveller 2: …        ┘
 * A message that doesn't follow this shape comes back as plain `text`.
 */
export function parseInquiryMessage(raw: string): ParsedInquiryMessage {
  const result: ParsedInquiryMessage = { details: [], country: "", travellers: [], text: "" };
  let body = raw.replace(/\r\n/g, "\n").trim();

  // Other travellers block (always last).
  const tIndex = body.indexOf("Other travellers:");
  if (tIndex >= 0) {
    const block = body.slice(tIndex + "Other travellers:".length);
    body = body.slice(0, tIndex).trim();
    for (const line of block.split("\n").map((l) => l.trim()).filter(Boolean)) {
      const m = line.match(/^Traveller \d+:\s*(.*)$/);
      if (!m) continue;
      const parts = m[1].split(/,\s*(?=(?:Country|Phone|Email):)/);
      const traveller: ParsedTraveller = { name: parts[0] ?? "", country: "", phone: "", email: "" };
      for (const p of parts.slice(1)) {
        const kv = p.match(/^(Country|Phone|Email):\s*(.*)$/);
        if (kv) traveller[kv[1].toLowerCase() as "country" | "phone" | "email"] = kv[2];
      }
      result.travellers.push(traveller);
    }
  }

  // Leading "Label: value" lines, up to the first blank line.
  const paragraphs = body.split(/\n\s*\n/);
  const first = paragraphs[0]?.split("\n") ?? [];
  if (first.length > 0 && first.every((l) => /^[A-Za-z][A-Za-z -]{1,30}:\s*\S/.test(l)) && /^(Package|Group departure|Private trip|Total price)/.test(first[0])) {
    for (const l of first) {
      const i = l.indexOf(":");
      result.details.push({ label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() });
    }
    paragraphs.shift();
  }

  // "Country: X" paragraph.
  if (paragraphs[0]?.match(/^Country:\s*(.+)$/)) {
    result.country = paragraphs[0].replace(/^Country:\s*/, "").trim();
    paragraphs.shift();
  }

  const text = paragraphs.join("\n\n").trim();
  result.text = text === NO_MESSAGE ? "" : text;
  return result;
}
