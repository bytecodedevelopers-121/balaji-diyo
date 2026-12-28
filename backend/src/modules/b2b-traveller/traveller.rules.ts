import type { B2BTravellerDocType } from '@prisma/client';

/** Trips that need a passport + back page + age check (comma-separated words in the package title). */
const HIGH_ALTITUDE_KEYWORDS = (process.env.B2B_STRICT_PACKAGE_KEYWORDS ?? 'kailash').split(',').map((k) => k.trim().toLowerCase()).filter(Boolean);
const AGE_WARNING = Number(process.env.B2B_AGE_WARNING ?? 70);
export const PASSPORT_VALIDITY_MONTHS = 6;

export const DOC_LABELS: Record<B2BTravellerDocType, string> = {
  PASSPORT_FRONT: 'Passport (photo page)', PASSPORT_BACK: 'Passport (back page)', PHOTO: 'Photo (white background)', ID_PROOF: 'ID proof (Aadhaar / voter ID)', MEDICAL_CERT: 'Medical certificate', OTHER: 'Other document',
};

export interface TravellerFacts {
  nationality: string;
  dateOfBirth: Date | null;
  passportNo: string | null;
  passportExpiry: Date | null;
  idType: string | null;
}

export interface TravellerIssue { code: 'PASSPORT_TOO_SOON' | 'AGE_LIMIT' | 'DETAILS_MISSING' | 'DOB_MISSING'; severity: 'blocker' | 'warning'; message: string }

export const isStrictTrip = (packageTitle: string): boolean => HIGH_ALTITUDE_KEYWORDS.some((k) => packageTitle.toLowerCase().includes(k));
const isIndian = (nationality: string): boolean => /^(india|indian|in)$/i.test(nationality.trim());

/** Indian nationals may travel to non-Kailash destinations on an Aadhaar / voter ID; everyone else needs a passport. */
export const needsPassport = (t: Pick<TravellerFacts, 'nationality'>, packageTitle: string): boolean => !isIndian(t.nationality) || isStrictTrip(packageTitle);

export const requiredDocTypes = (t: Pick<TravellerFacts, 'nationality'>, packageTitle: string): B2BTravellerDocType[] =>
  needsPassport(t, packageTitle) ? ['PASSPORT_FRONT', ...(isStrictTrip(packageTitle) ? (['PASSPORT_BACK'] as const) : []), 'PHOTO'] : ['ID_PROOF', 'PHOTO'];

export const ageOn = (dob: Date, on: Date): number => {
  let age = on.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday = on.getUTCMonth() < dob.getUTCMonth() || (on.getUTCMonth() === dob.getUTCMonth() && on.getUTCDate() < dob.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
};

const addMonths = (d: Date, m: number): Date => { const x = new Date(d.getTime()); x.setUTCMonth(x.getUTCMonth() + m); return x; };

export const travellerIssues = (t: TravellerFacts, ctx: { endDate: Date; packageTitle: string }): TravellerIssue[] => {
  const issues: TravellerIssue[] = [];
  const passport = needsPassport(t, ctx.packageTitle);
  if (passport && t.passportExpiry) {
    const mustBeValidUntil = addMonths(ctx.endDate, PASSPORT_VALIDITY_MONTHS);
    if (t.passportExpiry.getTime() < mustBeValidUntil.getTime()) {
      issues.push({ code: 'PASSPORT_TOO_SOON', severity: 'blocker', message: `Passport must be valid for ${PASSPORT_VALIDITY_MONTHS} months after the trip ends (until ${mustBeValidUntil.toISOString().slice(0, 10)}).` });
    }
  }
  if (passport ? !t.passportNo || !t.passportExpiry : !t.passportNo) {
    issues.push({ code: 'DETAILS_MISSING', severity: 'warning', message: passport ? 'Passport number and expiry are still needed.' : 'ID number is still needed.' });
  }
  if (isStrictTrip(ctx.packageTitle)) {
    if (!t.dateOfBirth) issues.push({ code: 'DOB_MISSING', severity: 'warning', message: 'Date of birth is needed for the permit application.' });
    else if (ageOn(t.dateOfBirth, ctx.endDate) >= AGE_WARNING) issues.push({ code: 'AGE_LIMIT', severity: 'warning', message: `Travellers aged ${AGE_WARNING}+ may be refused by the authorities for this trip.` });
  }
  return issues;
};

export const missingDocTypes = (t: Pick<TravellerFacts, 'nationality'>, packageTitle: string, have: B2BTravellerDocType[]): B2BTravellerDocType[] =>
  requiredDocTypes(t, packageTitle).filter((d) => !have.includes(d));

/** Whether the one document every traveller must have is on file: the passport photo page, or an ID proof where that is enough to travel. */
export const hasIdentityDoc = (t: Pick<TravellerFacts, 'nationality'>, packageTitle: string, have: B2BTravellerDocType[]): boolean =>
  have.includes('PASSPORT_FRONT') || (!needsPassport(t, packageTitle) && have.includes('ID_PROOF'));

/** Last four characters only — IDs are never shown in full in lists. */
export const maskId = (v: string | null): string | null => (v ? `${'•'.repeat(Math.max(v.length - 4, 0))}${v.slice(-4)}` : null);
