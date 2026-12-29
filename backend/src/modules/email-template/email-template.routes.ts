import { Router } from 'express';
import { emailTemplateController as controller } from '../../config/container';
import { authenticate } from '../../common/guards/jwt.guard';
import { requireInternalStaff } from '../../common/guards/b2b.guard';
import { authorize } from '../../common/guards/permission.guard';
import asyncHandler from '../../common/utils/asyncHandler';

const router = Router();
router.use(authenticate, requireInternalStaff);

const read = authorize('read:email_template');
const update = authorize('update:email_template');

router.get('/', read, asyncHandler(controller.findAll));
// Before /:key, which would match them.
router.get('/deliveries', read, asyncHandler(controller.findDeliveries));
router.post('/deliveries/:id/retry', update, asyncHandler(controller.retryDelivery));
router.get('/:key', read, asyncHandler(controller.findByKey));
router.put('/:key', update, asyncHandler(controller.update));
router.post('/:key/preview', read, asyncHandler(controller.preview));
router.post('/:key/test', update, asyncHandler(controller.sendTest));
router.post('/:key/reset', update, asyncHandler(controller.reset));

export default router;
