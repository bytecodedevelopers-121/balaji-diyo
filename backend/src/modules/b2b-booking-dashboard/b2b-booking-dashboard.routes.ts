import { Router } from 'express';
import { b2bBookingDashboardController } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { authorize } from '../../common/guards/permission.guard';
import { requireInternalStaff } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';

const router = Router();
const staff = [authenticate, requireInternalStaff, authorize('read:b2b_booking')];

router.get('/booking-dashboard/agencies', ...staff, asyncHandler(b2bBookingDashboardController.agencies));
router.get('/booking-dashboard/agencies/:partnerId/bookings', ...staff, asyncHandler(b2bBookingDashboardController.agencyBookings));
router.get('/booking-dashboard/destinations', ...staff, asyncHandler(b2bBookingDashboardController.destinations));

export default router;
