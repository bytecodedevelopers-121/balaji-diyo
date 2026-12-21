import { ApiError } from '../../common/exceptions/api-error';
import { B2BOnboardingRepository } from './b2b-onboarding.repository';
import { KycStorage } from '../b2b-common/b2b-kyc-storage';
import { toPartnerView } from '../b2b-common/b2b-partner.mapper';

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

  /** Tenant-scoped: a document id from another partner resolves to 404, never a read. */
  async getMyKycFile(partnerId: string, docId: string) {
    const doc = await this.repository.findKycDocument(partnerId, docId);
    if (!doc) throw new ApiError(404, 'Document not found');
    return { absolutePath: this.storage.resolve(doc.fileUrl), fileName: doc.fileName ?? 'document' };
  }
}
