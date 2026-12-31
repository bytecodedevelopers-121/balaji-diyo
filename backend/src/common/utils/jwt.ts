import jwt from 'jsonwebtoken';
import { TokenPayload } from '../../modules/auth/types';
import { ApiError } from '../exceptions/api-error';

/** `sid` names the UserSession row the token belongs to; absent only on tokens issued before sessions were recorded. */
type AccessPayload = TokenPayload & { sid?: string };

export const signAccessToken = (payload: TokenPayload, sid: string): string =>
  jwt.sign({ ...payload, sid }, process.env.JWT_SECRET!, { expiresIn: '15m' });

export const verifyAccessToken = (token: string): AccessPayload => {
  try {
    if (!process.env.JWT_SECRET) {
      throw new ApiError(500, 'JWT_SECRET is not configured');
    }

    return jwt.verify(token, process.env.JWT_SECRET!) as AccessPayload;
  } catch (error: any) {
    if (error.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Token has expired');
    }
    if (error.name === 'JsonWebTokenError') {
      throw new ApiError(401, 'Invalid token');
    }
    throw new ApiError(401, 'Authentication failed');
  }
};

/** Which password a session was started with: a refresh token stops working once the user's password changes. */
export const passwordVersion = (passwordChangedAt: Date | null): number => passwordChangedAt?.getTime() ?? 0;

type RefreshPayload = TokenPayload & { pwv?: number; sid?: string };

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const signRefreshToken = (payload: TokenPayload, passwordChangedAt: Date | null, sid: string): string =>
  jwt.sign({ ...payload, sid, pwv: passwordVersion(passwordChangedAt) }, process.env.JWT_REFRESH_SECRET!, { expiresIn: '7d' });

export const verifyRefreshToken = (token: string): RefreshPayload => {
  try {
    return jwt.verify(token, process.env.JWT_REFRESH_SECRET!) as RefreshPayload;
  } catch (error: any) {
    throw new ApiError(401, 'Invalid or expired refresh token');
  }
};