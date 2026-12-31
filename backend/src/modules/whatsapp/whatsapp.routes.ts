import { Router } from 'express';
import { whatsappWebhookController as controller } from '../../config/container';
import asyncHandler from '../../common/utils/asyncHandler';
import { verifyWhatsAppSignature } from './whatsapp-webhook.guard';

/** Called by Meta, not by users: authenticated by its signature instead of a login. */
const router = Router();
router.get('/', asyncHandler(controller.verify));
router.post('/', verifyWhatsAppSignature, asyncHandler(controller.receive));

export default router;
