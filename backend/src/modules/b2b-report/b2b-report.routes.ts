import { Router } from 'express';
import { b2bReportController as c } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { authorize } from '../../common/guards/permission.guard';
import { requireInternalStaff } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';

// Internal routes — mounted at /api/admin/b2b
export const adminReportRoutes = Router();
const staff = [authenticate, requireInternalStaff];
adminReportRoutes.get('/reports/overview', ...staff, authorize('read:b2b_finance'), asyncHandler(c.overview));
adminReportRoutes.get('/reports/departures', ...staff, authorize('read:b2b_booking'), asyncHandler(c.departures));
adminReportRoutes.get('/reports/departures/:id/manifest.csv', ...staff, authorize('read:b2b_booking'), asyncHandler(c.manifest));
adminReportRoutes.get('/reports/bookings.csv', ...staff, authorize('read:b2b_booking'), asyncHandler(c.bookingsCsv));
// Finance and booking figures are each left out (null) unless the viewer also holds that read permission.
adminReportRoutes.get('/partners/:id/summary', ...staff, authorize('read:b2b_partner'), asyncHandler(c.partnerSummary));
