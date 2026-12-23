import { Router } from 'express';
import { b2bCatalogController, b2bPackagePriceController } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { authorize } from '../../common/guards/permission.guard';
import { requireInternalStaff } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';

const router = Router();

router.get('/partners/:id/package-prices', authenticate, requireInternalStaff, authorize('read:b2b_contract'), asyncHandler(b2bPackagePriceController.list));
// The price that applies to the agency per package (own price or all-agents default), as its portal shows it.
router.get('/partners/:id/effective-prices', authenticate, requireInternalStaff, authorize('read:b2b_contract'), asyncHandler(b2bCatalogController.effectivePrices));
router.put('/partners/:id/package-prices', authenticate, requireInternalStaff, authorize('update:b2b_contract'), asyncHandler(b2bPackagePriceController.save));
router.get('/packages/:packageId/agent-prices', authenticate, requireInternalStaff, authorize('read:b2b_contract'), asyncHandler(b2bPackagePriceController.listForPackage));
router.put('/packages/:packageId/agent-prices', authenticate, requireInternalStaff, authorize('update:b2b_contract'), asyncHandler(b2bPackagePriceController.saveForPackage));

export default router;
