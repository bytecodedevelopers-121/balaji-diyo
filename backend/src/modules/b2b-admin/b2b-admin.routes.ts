import { Router } from 'express';
import { b2bAdminController } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { authorize } from '../../common/guards/permission.guard';
import { requireInternalStaff } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';
import { uploadKyc } from '../../config/multer';

const router = Router();

// Internal staff only (partner-bound accounts are refused here AND in `authenticate`),
// then the usual permission check.
router.use(authenticate, requireInternalStaff);

router.post('/partners', authorize('create:b2b_partner'), asyncHandler(b2bAdminController.createPartner));
router.get('/partners', authorize('read:b2b_partner'), asyncHandler(b2bAdminController.listPartners));
router.get('/partners/:id', authorize('read:b2b_partner'), asyncHandler(b2bAdminController.getPartner));
router.get('/partners/:id/kyc-documents/:docId/file', authorize('read:b2b_partner'), asyncHandler(b2bAdminController.downloadKycDocument));
router.post('/partners/:id/kyc-documents', authorize('update:b2b_partner'), uploadKyc.array('documents'), asyncHandler(b2bAdminController.uploadKycDocuments));
router.patch('/partners/:id/kyc-documents/:docId', authorize('update:b2b_partner'), uploadKyc.single('document'), asyncHandler(b2bAdminController.updateKycDocument));
router.patch('/partners/:id/kyc', authorize('update:b2b_partner'), asyncHandler(b2bAdminController.reviewKyc));
router.patch('/partners/:id', authorize('update:b2b_partner'), asyncHandler(b2bAdminController.updatePartner));
router.patch('/partners/:id/users/:userId', authorize('update:b2b_partner'), asyncHandler(b2bAdminController.updatePartnerUser));
router.put('/partners/:id/contacts', authorize('update:b2b_partner'), asyncHandler(b2bAdminController.saveContacts));
router.patch('/partners/:id/decision', authorize('update:b2b_partner'), asyncHandler(b2bAdminController.decide));

export default router;
