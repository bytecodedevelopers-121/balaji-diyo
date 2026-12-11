import { Router } from 'express';
import { b2bOnboardingController } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { requirePartnerUser, requirePartnerPermission } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';
import { uploadKyc } from '../../config/multer';

const router = Router();

// Partner-scoped. Deliberately NOT behind requireActivePartner: PENDING_KYC /
// REJECTED agencies must be able to see their status and (re)submit KYC.
router.get('/partner/me', authenticate, requirePartnerUser, asyncHandler(b2bOnboardingController.me));
router.post(
  '/onboarding/kyc-documents',
  authenticate, requirePartnerUser, requirePartnerPermission('update:portal_account'),
  uploadKyc.array('documents'),
  asyncHandler(b2bOnboardingController.uploadKycDocuments),
);
router.get(
  '/kyc-documents/:docId/file',
  authenticate, requirePartnerUser, requirePartnerPermission('update:portal_account'),
  asyncHandler(b2bOnboardingController.downloadKycDocument),
);

export default router;
