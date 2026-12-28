import type { CookieOptions } from 'express';
import { appConfig } from '../../config/app-config';

export const REFRESH_TOKEN_COOKIE = 'refreshToken';

export const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: appConfig.isProduction,
  sameSite: appConfig.isProduction ? 'none' : 'lax',
  path: '/api/auth',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};
