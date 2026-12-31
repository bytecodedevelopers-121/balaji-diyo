import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../../common/exceptions/api-error';
import { whatsappConfig } from '../../config/whatsapp';

export function safeEqual(a: string, b: string): boolean {
  const digest = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/** Lets only calls signed by Meta through. Needs the untouched bytes, so app.ts parses this route as raw. */
export function verifyWhatsAppSignature(req: Request, _res: Response, next: NextFunction): void {
  const { appSecret } = whatsappConfig;
  if (!appSecret) throw new ApiError(503, 'WhatsApp webhook is not configured');
  const signature = req.get('x-hub-signature-256') ?? '';
  const expected = Buffer.isBuffer(req.body) ? `sha256=${createHmac('sha256', appSecret).update(req.body).digest('hex')}` : null;
  if (!expected || !safeEqual(signature, expected)) throw new ApiError(401, 'Invalid signature');
  next();
}
