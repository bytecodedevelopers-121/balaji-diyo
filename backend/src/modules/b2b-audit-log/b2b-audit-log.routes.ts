import { Router } from 'express';
import { b2bAuditLogController as c, activityLogController } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { authorize } from '../../common/guards/permission.guard';
import { partnerOperational, requireInternalStaff } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';

// Mounted at /api/b2b. Any agency user may read their OWN activity; the
// `read:portal_audit` permission widens it to every user of the agency.
const router = Router();
router.get('/audit-log', ...partnerOperational(), asyncHandler(c.list));
router.get('/audit-log/export', ...partnerOperational(), asyncHandler(c.exportCsv));

// Internal — mounted at /api/admin/b2b. Staff see every entry (agency users and staff), filterable by agency.
export const adminAuditLogRoutes = Router();
adminAuditLogRoutes.get('/audit-log', authenticate, requireInternalStaff, authorize('read:activity-log'), asyncHandler(activityLogController.findAll));
adminAuditLogRoutes.get('/audit-log/export', authenticate, requireInternalStaff, authorize('read:activity-log'), asyncHandler(activityLogController.exportCsv));

export default router;
