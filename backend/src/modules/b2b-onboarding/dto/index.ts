import { z } from 'zod';
import { KYC_DOC_TYPE_MAX_LENGTH, KYC_MAX_FILES_PER_REQUEST } from '../../b2b-common/b2b.constants';

// Repeated multipart fields arrive as string | string[].
const docTypeList = z.preprocess(
  (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]),
  z.array(z.string().trim().min(1, 'Enter a document type').max(KYC_DOC_TYPE_MAX_LENGTH)).max(KYC_MAX_FILES_PER_REQUEST),
);

/** Staff upload on an agency's behalf (b2b-admin): one docTypes entry per file. */
export const UploadKycDocumentDto = z.object({ docTypes: docTypeList });
export type UploadKycDocumentDtoType = z.infer<typeof UploadKycDocumentDto>;

/** Agency upload from the partner portal: one named file per request. */
export const UploadMyKycDocumentDto = z.object({ docType: z.string().trim().min(1, 'Enter a document name').max(KYC_DOC_TYPE_MAX_LENGTH) });

export const KycDocumentParamsDto = z.object({ docId: z.string().min(1).max(64) });
