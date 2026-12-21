import { Router } from 'express';
import { b2bOnboardingController } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { requirePartnerUser, requirePartnerPermission } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';

const router = Router();

// Partner-scoped. Deliberately NOT behind requireActivePartner: a suspended agency can still see its status.
router.get('/partner/me', authenticate, requirePartnerUser, asyncHandler(b2bOnboardingController.me));
router.get(
  '/kyc-documents/:docId/file',
  authenticate, requirePartnerUser, requirePartnerPermission('update:portal_account'),
  asyncHandler(b2bOnboardingController.downloadKycDocument),
);

export default router;
