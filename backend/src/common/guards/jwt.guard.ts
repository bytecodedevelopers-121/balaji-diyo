import { Request, Response, NextFunction } from 'express';
import { ApiError } from '../exceptions/api-error';
import prisma from '../../config/prisma';
import { verifyAccessToken } from '../utils/jwt';
import type { B2BPartnerStatus, B2BUserRole } from '@prisma/client';

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      user?: AuthUserPayload;
    }
  }
}

// Update AuthUserPayload
export interface AuthUserPayload {
  userId: string;
  email: string;
  role: string;
  isSuperAdmin: boolean;
  permissions: string[];
  // B2B tenancy — always read fresh from the DB below, never from the JWT.
  // null on all three = internal staff / non-partner account.
  b2bPartnerId: string | null;
  b2bRole: B2BUserRole | null;
  b2bPartnerStatus: B2BPartnerStatus | null;
  /** Signed in with a system-generated temporary password: everything except changing it is refused. */
  mustChangePassword: boolean;
  sessionId: string;
  /** True when this agency user may only see bookings they created (booking-agent default; per-user override). */
}

// Partner (agency) accounts may only reach their own B2B API plus the
// identity endpoints every account needs. Every other router mounted under
// /api is internal-admin surface, many of them guarded by `authenticate`
// alone, so partner users are fail-closed out of them here, centrally,
// instead of relying on each route remembering to opt out.
const PARTNER_ALLOWED_PATHS = /^\/api\/(b2b|auth)(\/|$)|^\/api\/users\/me\//;

// While an account still holds a temporary password, only identity (/auth/*) and the password change itself are reachable.
const PASSWORD_CHANGE_ALLOWED_PATHS = /^\/api\/auth(\/|$)|^\/api\/users\/me\/password$/;
export const PASSWORD_CHANGE_REQUIRED_MESSAGE = 'Choose a new password to continue';
export const SESSION_ENDED_MESSAGE = 'Your session has ended. Please sign in again.';
export const TEMP_PASSWORD_EXPIRED_MESSAGE = 'Your temporary password has expired. Please contact us for new login details.';

export const authenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    let token = req.cookies?.userAccessToken;

    if (!token) {
      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith('Bearer ')) {
        token = authHeader.split(' ')[1];
      }
    }

    if (!token) {
      throw new ApiError(401, 'Authorization token missing');
    }

    // Verify JWT
    const payload = verifyAccessToken(token);

    if (!payload.userId) {
      throw new ApiError(401, 'Invalid token');
    }
    // Checked before the query: an undefined id would match any of the user's sessions.
    if (!payload.sid) throw new ApiError(401, SESSION_ENDED_MESSAGE);

    // Optional: Fetch fresh permissions from DB (recommended for security)
    const userWithPermissions = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: {
        role: {
          include: {
            permissions: true,
          },
        },
        b2bPartner: { select: { status: true, deletedAt: true } },
        sessions: { where: { id: payload.sid, expiresAt: { gt: new Date() } }, select: { id: true } },
      },
    });

    if (!userWithPermissions || !userWithPermissions.isActive || userWithPermissions.deletedAt) {
      throw new ApiError(401, 'User account is inactive or not found');
    }
    if (userWithPermissions.sessions.length === 0) throw new ApiError(401, SESSION_ENDED_MESSAGE);

    if (userWithPermissions.b2bPartnerId) {
      if (!userWithPermissions.b2bPartner || userWithPermissions.b2bPartner.deletedAt) {
        throw new ApiError(401, 'Partner account is no longer available');
      }
      const path = req.originalUrl.split('?')[0] ?? '';
      if (!PARTNER_ALLOWED_PATHS.test(path)) {
        throw new ApiError(403, 'Partner accounts cannot access this resource');
      }
    }

    if (userWithPermissions.mustChangePassword) {
      if (userWithPermissions.tempPasswordExpiresAt && userWithPermissions.tempPasswordExpiresAt.getTime() <= Date.now()) {
        throw new ApiError(401, TEMP_PASSWORD_EXPIRED_MESSAGE);
      }
      const path = req.originalUrl.split('?')[0] ?? '';
      if (!PASSWORD_CHANGE_ALLOWED_PATHS.test(path)) throw new ApiError(403, PASSWORD_CHANGE_REQUIRED_MESSAGE);
    }

    // Build clean user object
    const userPermissions = userWithPermissions.role.permissions.map(
      (p) => `${p.action}:${p.subject}`
    );

    req.user = {
      userId: userWithPermissions.id,
      email: userWithPermissions.email,
      role: userWithPermissions.role.name,
      isSuperAdmin: userWithPermissions.isSuperAdmin,
      permissions: userPermissions,
      b2bPartnerId: userWithPermissions.b2bPartnerId,
      b2bRole: userWithPermissions.b2bRole,
      b2bPartnerStatus: userWithPermissions.b2bPartner?.status ?? null,
      mustChangePassword: userWithPermissions.mustChangePassword,
      sessionId: payload.sid,
    };

    next();
  } catch (err) {
    next(err);
  }
};