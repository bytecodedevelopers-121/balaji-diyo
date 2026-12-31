import { ApiError } from '../../common/exceptions/api-error';
import { B2BOnboardingRepository } from './b2b-onboarding.repository';
import { KycStorage } from '../b2b-common/b2b-kyc-storage';
import { toPartnerView } from '../b2b-common/b2b-partner.mapper';
import { buildAuditEntry } from '../b2b-common/b2b-audit';
import { KYC_MAX_AWAITING_REVIEW } from '../b2b-common/b2b.constants';

export class B2BOnboardingService {
  constructor(
    private repository: B2BOnboardingRepository,
    private storage: KycStorage,
  ) {}

  async getMyPartner(partnerId: string, b2bRole: string | null) {
    const partner = await this.repository.findPartnerDetail(partnerId);
    if (!partner) throw new ApiError(404, 'Partner not found');
    return { ...toPartnerView(partner), myRole: b2bRole };
  }

  /** Stored unverified; staff verify or reject it in the admin panel. */
  async uploadMyKycDocument(partnerId: string, userId: string, docType: string, file?: Express.Multer.File) {
    if (!file) throw new ApiError(400, 'Choose a file to upload');
    if ((await this.repository.countAwaitingReview(partnerId)) >= KYC_MAX_AWAITING_REVIEW) {
      throw new ApiError(409, `You already have ${KYC_MAX_AWAITING_REVIEW} documents waiting for review. Please wait until we have checked them.`);
    }
    const stored = await this.storage.save(partnerId, file);
    try {
      return await this.repository.addKycDocument({ partnerId, docType, ...stored }, (doc) => buildAuditEntry({
        actorType: 'user', actorId: userId, action: 'partner.kyc_uploaded_by_agency', title: 'Agency document uploaded',
        category: 'b2b_partner', categoryId: partnerId,
        data: { documentId: doc.id, docType: doc.docType },
      }));
    } catch (err) {
      await this.storage.removeQuietly([stored.fileUrl]);
      throw err;
    }
  }

  /** Tenant-scoped: a document id from another partner resolves to 404, never a read. */
  async getMyKycFile(partnerId: string, docId: string) {
    const doc = await this.repository.findKycDocument(partnerId, docId);
    if (!doc) throw new ApiError(404, 'Document not found');
    return { absolutePath: this.storage.resolve(doc.fileUrl), fileName: doc.fileName ?? 'document' };
  }
}
