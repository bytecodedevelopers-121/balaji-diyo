import { Router } from 'express';
import { b2bSettlementController, b2bSettlementAdminController } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { authorize } from '../../common/guards/permission.guard';
import { partnerOperational, requireInternalStaff } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';

// Partner — mounted at /api/b2b. Any active agency user sees what is due; statements are for agency admins and finance managers.
export const partnerSettlementRoutes = Router();
partnerSettlementRoutes.get('/dues', ...partnerOperational(), asyncHandler(b2bSettlementController.dues));
partnerSettlementRoutes.get('/settlements/summary', ...partnerOperational('read:portal_finance'), asyncHandler(b2bSettlementController.summary));
partnerSettlementRoutes.get('/settlements/export', ...partnerOperational('read:portal_finance'), asyncHandler(b2bSettlementController.export));

// Internal — mounted at /api/admin/b2b
export const adminSettlementRoutes = Router();
adminSettlementRoutes.get('/settlements', authenticate, requireInternalStaff, authorize('read:b2b_finance'), asyncHandler(b2bSettlementAdminController.list));
adminSettlementRoutes.get('/partners/:id/settlements/export', authenticate, requireInternalStaff, authorize('read:b2b_finance'), asyncHandler(b2bSettlementAdminController.export));
