import { Router } from 'express';
import { b2bTravellerController as c } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { authorize } from '../../common/guards/permission.guard';
import { partnerOperational, requireInternalStaff } from '../../common/guards/b2b.guard';
import asyncHandler from '../../common/utils/asyncHandler';
import { uploadTravellerDocument } from '../../config/multer';

// Partner routes — mounted at /api/b2b
export const partnerTravellerRoutes = Router();
const view = partnerOperational('read:portal_booking');
const book = partnerOperational('create:portal_traveller');
partnerTravellerRoutes.patch('/bookings/:id/travellers/:travellerId', ...book, asyncHandler(c.update));
partnerTravellerRoutes.post('/bookings/:id/travellers/:travellerId/documents', ...book, uploadTravellerDocument.array('file', 1), asyncHandler(c.upload));
partnerTravellerRoutes.get('/bookings/:id/travellers/:travellerId/documents/:docId/file', ...view, asyncHandler(c.file));
partnerTravellerRoutes.delete('/bookings/:id/travellers/:travellerId/documents/:docId', ...book, asyncHandler(c.remove));
partnerTravellerRoutes.get('/clients', ...view, asyncHandler(c.clients));
partnerTravellerRoutes.get('/clients/:id', ...view, asyncHandler(c.client));
partnerTravellerRoutes.patch('/clients/:id', ...book, asyncHandler(c.updateClient));
partnerTravellerRoutes.post('/clients/:id/archive', ...book, asyncHandler(c.archiveClient));
partnerTravellerRoutes.post('/clients/:id/restore', ...book, asyncHandler(c.restoreClient));
partnerTravellerRoutes.delete('/clients/:id', ...partnerOperational('delete:portal_traveller'), asyncHandler(c.deleteClient));

// Internal routes — mounted at /api/admin/b2b
export const adminTravellerRoutes = Router();
adminTravellerRoutes.get('/bookings/:id/travellers/:travellerId/documents/:docId/file', authenticate, requireInternalStaff, authorize('read:b2b_booking'), asyncHandler(c.adminFile));
