import { z } from 'zod';
import { KYC_DOC_TYPE_MAX_LENGTH } from '../../b2b-common/b2b.constants';
import { canonicalCountry, isValidPhone, normalizeWebsite } from '../../../common/utils/contact-fields';

const phone = z.string().trim().max(40).refine(isValidPhone, 'Enter a valid phone number, e.g. +977 9801234567');
const website = z.string().trim().max(200).transform((v, ctx) => {
  const url = normalizeWebsite(v);
  if (!url) { ctx.addIssue({ code: 'custom', message: 'Enter a valid website, e.g. https://agency.com' }); return z.NEVER; }
  return url;
});
const country = z.string().trim().max(100).transform((v, ctx) => {
  const name = canonicalCountry(v);
  if (!name) { ctx.addIssue({ code: 'custom', message: 'Choose a country from the list' }); return z.NEVER; }
  return name;
});

// The agency's settlement currency: wallet, ledger and bookings are all in this one currency.
const settlementCurrency = z.preprocess((v) => (typeof v === 'string' ? v.trim().toUpperCase() : v), z.enum(['NPR', 'INR', 'USD']));

export const ListPartnersQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  q: z.string().trim().max(100).optional(),
});
export type ListPartnersQueryDtoType = z.infer<typeof ListPartnersQueryDto>;

export const PartnerParamsDto = z.object({ id: z.string().min(1).max(64) });
export const PartnerDocParamsDto = z.object({ id: z.string().min(1).max(64), docId: z.string().min(1).max(64) });

export const ReviewKycDto = z
  .object({
    documentId: z.string().min(1).max(64),
    action: z.enum(['VERIFY', 'REJECT']),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((v) => v.action !== 'REJECT' || (v.notes && v.notes.length >= 3), {
    message: 'notes are required when rejecting a document',
    path: ['notes'],
  });
export type ReviewKycDtoType = z.infer<typeof ReviewKycDto>;

// Multipart: an empty docType input arrives as "" — treat as unchanged.
export const UpdateKycDocumentDto = z.object({
  docType: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.string().trim().min(1).max(KYC_DOC_TYPE_MAX_LENGTH).optional()),
});
export type UpdateKycDocumentDtoType = z.infer<typeof UpdateKycDocumentDto>;

export const PartnerDecisionDto = z
  .object({
    status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
    rejectionReason: z.string().trim().max(2000).optional(), // reason shown to the partner when SUSPENDED
    currency: settlementCurrency.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Provide at least one field to change' });
export const ContactPersonDto = z
  .object({
    id: z.string().min(1).max(64).optional(), // present = update that contact; absent = new
    name: z.string().trim().min(1).max(150),
    designation: z.string().trim().min(1).max(150),
    phone: phone.optional().or(z.literal('').transform(() => undefined)),
    email: z.string().trim().email().max(254).optional().or(z.literal('').transform(() => undefined)),
    isPrimary: z.boolean().optional(),
  })
  .refine((c) => !!c.phone || !!c.email, { message: 'Add a phone number or an email for each contact', path: ['phone'] });
export type ContactPersonDtoType = z.infer<typeof ContactPersonDto>;

const contactList = z.array(ContactPersonDto).max(20);
export const SaveContactsDto = z.object({ contacts: contactList });
export type SaveContactsDtoType = z.infer<typeof SaveContactsDto>;

export const CreatePartnerDto = z.object({
  contacts: contactList.optional(),
  legalName: z.string().trim().min(2).max(200),
  tradeName: z.string().trim().max(200).optional(),
  email: z.string().trim().email().max(254),
  phone: phone.optional(),
  country,
  city: z.string().trim().max(100).optional(),
  address: z.string().trim().max(300).optional(),
  website: website.optional(),
  taxOrRegNumber: z.string().trim().max(100).optional(),
  currency: settlementCurrency.optional(),
  adminFirstName: z.string().trim().min(1).max(80),
  adminLastName: z.string().trim().min(1).max(80),
  adminEmail: z.string().trim().email().max(254),
});
export type CreatePartnerDtoType = z.infer<typeof CreatePartnerDto>;

export type PartnerDecisionDtoType = z.infer<typeof PartnerDecisionDto>;

// A blank optional field clears it (stored as null).
const clearable = <T extends z.ZodType>(schema: T) => z.union([z.literal('').transform(() => null), z.null(), schema]).optional();

/** Staff correct an agency's business details. Only the fields sent change. */
export const UpdatePartnerDto = z
  .object({
    legalName: z.string().trim().min(2).max(200).optional(),
    tradeName: clearable(z.string().trim().max(200)),
    email: z.string().trim().email().max(254).optional(),
    phone: clearable(phone),
    country: country.optional(),
    city: clearable(z.string().trim().max(100)),
    address: clearable(z.string().trim().max(300)),
    website: clearable(website),
    taxOrRegNumber: clearable(z.string().trim().max(100)),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Provide at least one field to change' });
export type UpdatePartnerDtoType = z.infer<typeof UpdatePartnerDto>;

export const PartnerUserParamsDto = z.object({ id: z.string().min(1).max(64), userId: z.string().min(1).max(64) });

/** Staff correct a portal user's name or login email (e.g. a typo in the email the agency was created with). */
export const UpdatePartnerUserDto = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254).optional(),
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Provide at least one field to change' });
export type UpdatePartnerUserDtoType = z.infer<typeof UpdatePartnerUserDto>;
