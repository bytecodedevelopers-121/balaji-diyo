import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { Request, Response, NextFunction } from 'express';
import env from '../../config/env';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Partner-portal requests arrive from the Next.js server, so the connection shows that server's address. The portal
 * sends the visitor's address in X-Portal-Client-IP; it is believed only alongside the shared secret, because anyone
 * can call the API directly with any header. Everything downstream then reads the visitor's address from `req.ip`.
 */
export const portalClientIp = (req: Request, _res: Response, next: NextFunction): void => {
  const secret = req.get('x-portal-secret');
  const ip = req.get('x-portal-client-ip');
  if (env.PORTAL_PROXY_SECRET && secret && ip && isIP(ip) && timingSafeEqual(digest(secret), digest(env.PORTAL_PROXY_SECRET))) {
    Object.defineProperty(req, 'ip', { value: ip, configurable: true });
  }
  next();
};
