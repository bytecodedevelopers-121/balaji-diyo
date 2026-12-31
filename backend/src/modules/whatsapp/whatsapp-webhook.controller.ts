import type { Request, Response } from 'express';
import { ApiError } from '../../common/exceptions/api-error';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { whatsappConfig } from '../../config/whatsapp';
import { readStatusUpdates, WhatsAppWebhookDto } from './dto';
import type { WhatsAppOutboxService } from './whatsapp-outbox.service';
import { safeEqual } from './whatsapp-webhook.guard';

const parseJson = (body: Buffer): unknown => {
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    throw new ApiError(400, 'Invalid JSON');
  }
};

export class WhatsAppWebhookController {
  constructor(private service: WhatsAppOutboxService) {}

  /** Meta's one-off check when the callback URL is saved. It expects the bare challenge, not our usual envelope. */
  verify = async (req: Request, res: Response) => {
    const { webhookVerifyToken } = whatsappConfig;
    const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
    if (!webhookVerifyToken || mode !== 'subscribe' || typeof token !== 'string' || typeof challenge !== 'string' || !safeEqual(token, webhookVerifyToken))
      throw new ApiError(403, 'Verification failed');
    res.type('text/plain').send(challenge);
  };

  /** A database error answers 500 on purpose: Meta then sends the update again. */
  receive = async (req: Request, res: Response) => {
    const payload = WhatsAppWebhookDto.parse(parseJson(req.body as Buffer));
    await this.service.applyStatuses(readStatusUpdates(payload));
    SuccessResponseDto.send(res, { message: 'Received', req });
  };
}
