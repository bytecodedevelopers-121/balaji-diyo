import { Router } from 'express';
import { b2bOnboardingController } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { partnerOperational, requirePartnerUser, requirePartnerPermission } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';
import { uploadKyc } from '../../config/multer';

const router = Router();

// Partner-scoped. Deliberately NOT behind requireActivePartner: a suspended agency can still see its status.
router.get('/partner/me', authenticate, requirePartnerUser, asyncHandler(b2bOnboardingController.me));
router.get(
  '/kyc-documents/:docId/file',
  authenticate, requirePartnerUser, requirePartnerPermission('update:portal_account'),
  asyncHandler(b2bOnboardingController.downloadKycDocument),
);
// Uploading, unlike viewing, needs an active agency.
router.post(
  '/kyc-documents',
  ...partnerOperational('update:portal_account'),
  uploadKyc.single('document'),
  asyncHandler(b2bOnboardingController.uploadKycDocument),
);

export default router;
