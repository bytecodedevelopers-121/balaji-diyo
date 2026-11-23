import { Router } from 'express';
import { b2bPaymentProofController as c } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { authorize } from '../../common/guards/permission.guard';
import { partnerOperational, requireInternalStaff } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';
import { uploadPaymentProof } from '../../config/multer';

// Partner routes — mounted at /api/b2b. Same roles as a gateway top-up: agency admin and finance manager.
export const partnerPaymentProofRoutes = Router();
partnerPaymentProofRoutes.get('/payments/instructions', ...partnerOperational('AGENCY_ADMIN', 'FINANCE_MANAGER'), asyncHandler(c.instructions));
partnerPaymentProofRoutes.get('/payments/proofs', ...partnerOperational('AGENCY_ADMIN', 'FINANCE_MANAGER'), asyncHandler(c.listMine));
partnerPaymentProofRoutes.post('/payments/proofs', ...partnerOperational('AGENCY_ADMIN', 'FINANCE_MANAGER'), uploadPaymentProof.array('receipt', 1), asyncHandler(c.submit));
partnerPaymentProofRoutes.get('/payments/proofs/:id/receipt', ...partnerOperational('AGENCY_ADMIN', 'FINANCE_MANAGER'), asyncHandler(c.myFile));

// Internal routes — mounted at /api/admin/b2b
export const adminPaymentProofRoutes = Router();
adminPaymentProofRoutes.get('/payment-proofs', authenticate, requireInternalStaff, authorize('read:b2b_finance'), asyncHandler(c.list));
adminPaymentProofRoutes.get('/payment-proofs/:id', authenticate, requireInternalStaff, authorize('read:b2b_finance'), asyncHandler(c.get));
adminPaymentProofRoutes.get('/payment-proofs/:id/receipt', authenticate, requireInternalStaff, authorize('read:b2b_finance'), asyncHandler(c.file));
adminPaymentProofRoutes.post('/payment-proofs/:id/approve', authenticate, requireInternalStaff, authorize('update:b2b_finance'), asyncHandler(c.approve));
adminPaymentProofRoutes.post('/payment-proofs/:id/reject', authenticate, requireInternalStaff, authorize('update:b2b_finance'), asyncHandler(c.reject));
