import { Router } from 'express';
import { b2bTravellerController as c } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { authorize } from '../../common/guards/permission.guard';
import { partnerOperational, requireInternalStaff } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';
import { uploadPaymentProof } from '../../config/multer';

// Partner routes — mounted at /api/b2b
export const partnerTravellerRoutes = Router();
const book = partnerOperational('AGENCY_ADMIN', 'BOOKING_AGENT');
partnerTravellerRoutes.patch('/bookings/:id/travellers/:travellerId', ...book, asyncHandler(c.update));
partnerTravellerRoutes.post('/bookings/:id/travellers/:travellerId/documents', ...book, uploadPaymentProof.array('file', 1), asyncHandler(c.upload));
partnerTravellerRoutes.get('/bookings/:id/travellers/:travellerId/documents/:docId/file', ...partnerOperational(), asyncHandler(c.file));
partnerTravellerRoutes.delete('/bookings/:id/travellers/:travellerId/documents/:docId', ...book, asyncHandler(c.remove));
partnerTravellerRoutes.get('/clients', ...partnerOperational(), asyncHandler(c.clients));
partnerTravellerRoutes.get('/clients/:id', ...partnerOperational(), asyncHandler(c.client));

// Internal routes — mounted at /api/admin/b2b
export const adminTravellerRoutes = Router();
adminTravellerRoutes.get('/bookings/:id/travellers/:travellerId/documents/:docId/file', authenticate, requireInternalStaff, authorize('read:b2b_booking'), asyncHandler(c.adminFile));
