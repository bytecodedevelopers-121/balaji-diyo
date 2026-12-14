import { Router } from 'express';
import { b2bPackagePriceController } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { authorize } from '../../common/guards/permission.guard';
import { requireInternalStaff } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';

const router = Router();

router.get('/partners/:id/package-prices', authenticate, requireInternalStaff, authorize('read:b2b_contract'), asyncHandler(b2bPackagePriceController.list));
router.put('/partners/:id/package-prices', authenticate, requireInternalStaff, authorize('update:b2b_contract'), asyncHandler(b2bPackagePriceController.save));

export default router;
