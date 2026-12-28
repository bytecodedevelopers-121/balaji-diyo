import { Router } from 'express';
import { b2bBookingController, b2bBookingAdminController } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { authorize } from '../../common/guards/permission.guard';
import { partnerOperational, requireInternalStaff } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';

// Partner routes — mounted at /api/b2b (per-route guards: the prefix also hosts the public registration route).
export const partnerBookingRoutes = Router();
// Finance users reach bookings too: the Payments page lists the ones with a balance.
const viewBookings = partnerOperational('read:portal_booking', 'read:portal_finance', 'create:portal_finance');
// Every agency booking starts as a request: staff approve it before it is confirmed.
partnerBookingRoutes.post('/bookings/on-request', ...partnerOperational('create:portal_booking'), asyncHandler(b2bBookingController.onRequest));
partnerBookingRoutes.get('/bookings', ...viewBookings, asyncHandler(b2bBookingController.list));
partnerBookingRoutes.get('/bookings/:id', ...viewBookings, asyncHandler(b2bBookingController.get));
partnerBookingRoutes.patch('/bookings/:id', ...partnerOperational('update:portal_booking'), asyncHandler(b2bBookingController.update));
partnerBookingRoutes.post('/bookings/:id/cancel', ...partnerOperational('update:portal_booking'), asyncHandler(b2bBookingController.cancel));
partnerBookingRoutes.post('/bookings/:id/resubmit', ...partnerOperational('update:portal_booking'), asyncHandler(b2bBookingController.resubmit));
partnerBookingRoutes.post('/bookings/:id/amend', ...partnerOperational('update:portal_booking'), asyncHandler(b2bBookingController.amend));

// Internal routes — mounted at /api/admin/b2b
export const adminBookingRoutes = Router();
const staff = [authenticate, requireInternalStaff];
// Runs the same job the scheduler runs every 10 minutes (complete finished trips).
adminBookingRoutes.post('/bookings/sweep', ...staff, authorize('update:b2b_finance'), asyncHandler(b2bBookingAdminController.sweepBookings));
adminBookingRoutes.get('/bookings', ...staff, authorize('read:b2b_booking'), asyncHandler(b2bBookingAdminController.list));
adminBookingRoutes.get('/bookings/:id', ...staff, authorize('read:b2b_booking'), asyncHandler(b2bBookingAdminController.get));
adminBookingRoutes.post('/bookings/:id/approve', ...staff, authorize('update:b2b_booking'), asyncHandler(b2bBookingAdminController.approve));
adminBookingRoutes.post('/bookings/:id/request-changes', ...staff, authorize('update:b2b_booking'), asyncHandler(b2bBookingAdminController.requestChanges));
adminBookingRoutes.post('/bookings/:id/reject', ...staff, authorize('update:b2b_booking'), asyncHandler(b2bBookingAdminController.reject));
adminBookingRoutes.post('/bookings/:id/cancel', ...staff, authorize('update:b2b_booking'), asyncHandler(b2bBookingAdminController.cancel));
adminBookingRoutes.post('/bookings/:id/amendment/resolve', ...staff, authorize('update:b2b_booking'), asyncHandler(b2bBookingAdminController.resolveAmendment));
