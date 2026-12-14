import { z } from 'zod';
import { KYC_DOC_TYPES } from '../../b2b-common/b2b.constants';

const money = z.number().min(0).max(9_999_999_999);

export const ListPartnersQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(['PENDING_KYC', 'ACTIVE', 'SUSPENDED', 'REJECTED']).optional(),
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
  docType: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.enum(KYC_DOC_TYPES).optional()),
});
export type UpdateKycDocumentDtoType = z.infer<typeof UpdateKycDocumentDto>;

export const PartnerDecisionDto = z
  .object({
    status: z.enum(['ACTIVE', 'REJECTED', 'SUSPENDED']).optional(),
    rejectionReason: z.string().trim().max(2000).optional(), // reason shown to the partner for REJECTED / SUSPENDED
    creditLimit: money.optional(),
    currency: z.string().trim().length(3).transform((c) => c.toUpperCase()).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Provide at least one field to change' })
  .refine((v) => v.status !== 'REJECTED' || (v.rejectionReason && v.rejectionReason.length >= 3), {
    message: 'rejectionReason is required when rejecting a partner',
    path: ['rejectionReason'],
  });
export const ContactPersonDto = z
  .object({
    id: z.string().min(1).max(64).optional(), // present = update that contact; absent = new
    name: z.string().trim().min(1).max(150),
    designation: z.string().trim().min(1).max(150),
    phone: z.string().trim().max(40).optional(),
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
  phone: z.string().trim().max(40).optional(),
  country: z.string().trim().min(2).max(100),
  city: z.string().trim().max(100).optional(),
  address: z.string().trim().max(300).optional(),
  website: z.string().trim().max(200).optional(),
  taxOrRegNumber: z.string().trim().max(100).optional(),
  creditLimit: money.optional(),
  adminFirstName: z.string().trim().min(1).max(80),
  adminLastName: z.string().trim().min(1).max(80),
  adminEmail: z.string().trim().email().max(254),
});
export type CreatePartnerDtoType = z.infer<typeof CreatePartnerDto>;

export type PartnerDecisionDtoType = z.infer<typeof PartnerDecisionDto>;
