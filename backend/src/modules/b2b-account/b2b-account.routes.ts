import { Router } from 'express';
import { b2bAccountController as c } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { authorize } from '../../common/guards/permission.guard';
import { requireInternalStaff } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';
import { b2bPasswordResetLimiter } from '../../config/rate-limit';

// Public — mounted at /api/b2b. Only consumes a link a staff member issued; there is no self-service "forgot password".
export const publicAccountRoutes = Router();
publicAccountRoutes.post('/auth/reset-password', b2bPasswordResetLimiter, asyncHandler(c.reset));

// Internal — mounted at /api/admin/b2b
export const adminAccountRoutes = Router();
adminAccountRoutes.post('/partners/:id/users/:userId/reset-password', authenticate, requireInternalStaff, authorize('update:b2b_partner'), asyncHandler(c.issueReset));
