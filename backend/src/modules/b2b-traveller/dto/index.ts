import { z } from 'zod';
import { dateInput } from '../../b2b-common/b2b-inputs';

const text = (max: number) => z.string().trim().max(max);

export const UpdateTravellerDto = z
  .object({
    fullName: z.string().trim().min(1).max(150),
    gender: text(20),
    email: z.string().trim().email().max(254),
    dateOfBirth: dateInput.nullable(),
    nationality: z.string().trim().min(2).max(80),
    countryCode: z.string().trim().min(1).max(10),
    // Compulsory on every booking, so they can be corrected but not cleared.
    mobileNumber: text(30).min(1, 'Mobile number is required'),
    passportNo: text(40).min(1, 'Passport / ID number is required'),
    passportExpiry: dateInput.nullable(),
    idType: z.enum(['PASSPORT', 'AADHAAR', 'VOTER_ID', 'NATIONAL_ID']).nullable(),
    emergencyContact: text(200),
    dietary: text(60),
  })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Provide at least one field to change' });
export type UpdateTravellerDtoType = z.infer<typeof UpdateTravellerDto>;

export const DOC_TYPES = ['PASSPORT_FRONT', 'PASSPORT_BACK', 'PHOTO', 'ID_PROOF', 'MEDICAL_CERT', 'OTHER'] as const;
/** The fixed types name themselves; an OTHER document needs the agency's own name for it. */
export const UploadDocumentDto = z
  .object({ docType: z.enum(DOC_TYPES), name: text(100).optional() })
  .refine((v) => v.docType !== 'OTHER' || !!v.name, { message: 'Enter a document name', path: ['name'] })
  .transform((v) => ({ docType: v.docType, name: v.docType === 'OTHER' ? v.name ?? null : null }));
export type UploadDocumentDtoType = z.infer<typeof UploadDocumentDto>;

const id = z.string().min(1).max(64);
export const TravellerParamsDto = z.object({ id, travellerId: id });
export const DocumentParamsDto = z.object({ id, travellerId: id, docId: id });
export const ClientParamsDto = z.object({ id });
export const ClientsQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
  q: text(100).optional(),
  status: z.enum(['ACTIVE', 'ARCHIVED']).default('ACTIVE'),
});
export type ClientsQueryDtoType = z.infer<typeof ClientsQueryDto>;
