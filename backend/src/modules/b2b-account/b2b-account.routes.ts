import { Router } from 'express';
import { b2bAccountController as c } from '../../config/container';
import asyncHandler from '../../common/utils/asyncHandler';
import { b2bPasswordResetLimiter } from '../../config/rate-limit';

// Public — mounted at /api/b2b. Tight per-IP cap: these are anonymous and one of them sends email.
export const publicAccountRoutes = Router();
publicAccountRoutes.post('/auth/forgot-password', b2bPasswordResetLimiter, asyncHandler(c.forgot));
publicAccountRoutes.post('/auth/reset-password', b2bPasswordResetLimiter, asyncHandler(c.reset));
