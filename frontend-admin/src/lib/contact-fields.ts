// Validation for agency contact fields (phone, website, country). Mirrored in backend/src/common/utils/contact-fields.ts:
// keep the two in step so the form and the API accept and reject the same values.

// ISO 3166-1 alpha-2 codes of countries and territories. Display names come from Intl so they are not hand-kept.
const ISO_REGIONS = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
/** English country names, sorted. */
export const COUNTRY_NAMES: readonly string[] = ISO_REGIONS.map((c) => regionNames.of(c) ?? c).sort((a, b) => a.localeCompare(b));

const byKey = new Map<string, string>();
for (const code of ISO_REGIONS) {
  const name = regionNames.of(code) ?? code;
  byKey.set(name.toLowerCase(), name);
  byKey.set(code.toLowerCase(), name);
}
// Common short forms people type.
for (const [alias, code] of [['usa', 'US'], ['uk', 'GB'], ['uae', 'AE'], ['united states of america', 'US'], ['great britain', 'GB']] as const) byKey.set(alias, regionNames.of(code) ?? code);

/** The canonical country name for a name, ISO code or common alias (any case), or null when it is not a country. */
export function canonicalCountry(input: string): string | null {
  return byKey.get(input.trim().replace(/\s+/g, ' ').toLowerCase()) ?? null;
}

/** A phone number: optional leading + (may sit inside a bracket, e.g. "(+91)"), then digits with spaces, dashes, dots or brackets; 7 to 15 digits in all (E.164). */
export function isValidPhone(input: string): boolean {
  const v = input.trim();
  if (!/^\(?\+?[\d\s\-().]+$/.test(v)) return false;
  const digits = v.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15;
}

/** A website as https://host[/path], adding https:// when no scheme is given; null when it is not a web address with a real domain. */
export function normalizeWebsite(input: string): string | null {
  const v = input.trim();
  if (!v || /\s/.test(v)) return null;
  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    // A hostname with a dot and a 2+ letter top-level domain, e.g. agency.com, not "abc" or "localhost".
    if (!/^([a-z\d]([a-z\d-]*[a-z\d])?\.)+[a-z]{2,}$/i.test(url.hostname)) return null;
    return withScheme;
  } catch {
    return null;
  }
}
