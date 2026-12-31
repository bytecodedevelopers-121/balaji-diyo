import bcrypt from 'bcrypt';
import { AuthRepository } from './auth.repository';
import { AccessTokenResponse, AuthResponse, TokenPayload } from './types';
import { ApiError } from '../../common/exceptions/api-error';
import { LoginDtoType } from './dto/login.dto';
import { passwordVersion, SESSION_TTL_MS, signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken } from '../../common/utils/jwt';
import { SESSION_ENDED_MESSAGE, TEMP_PASSWORD_EXPIRED_MESSAGE } from '../../common/guards/jwt.guard';

/** A temporary password that was never replaced stops working at its expiry. */
const tempPasswordExpired = (u: { mustChangePassword: boolean; tempPasswordExpiresAt: Date | null }) =>
  u.mustChangePassword && !!u.tempPasswordExpiresAt && u.tempPasswordExpiresAt.getTime() <= Date.now();

export class AuthService {
  constructor(private repository: AuthRepository) {}

  async login(dto: LoginDtoType, ip?: string): Promise<AuthResponse> {
    const user = await this.repository.findByEmail(dto.email);
    if (!user) {
      await this.recordUnknownLogin(dto.email, ip);
      throw new ApiError(401, 'Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      await this.recordLogin(user, false, ip);
      throw new ApiError(401, 'Invalid credentials');
    }

    if (!user.isActive) {
      await this.recordLogin(user, false, ip);
      throw new ApiError(403, 'Account is inactive');
    }

    if (tempPasswordExpired(user)) {
      await this.recordLogin(user, false, ip);
      throw new ApiError(401, TEMP_PASSWORD_EXPIRED_MESSAGE);
    }

    await this.repository.updateLastLogin(user.id);
    await this.recordLogin(user, true, ip);

    return this.buildAuthResponse(user);
  }

  // Agency users' events carry their partnerId (visible in the agency's audit log); everyone else is staff-side only.
  private recordLogin(user: { id: string; b2bPartnerId: string | null }, ok: boolean, ip?: string) {
    const action = ok ? 'auth.login' : 'auth.login_failed';
    return this.repository.recordAuthEvent({
      loggerType: user.b2bPartnerId ? 'user' : 'admin',
      loggerId: user.id,
      primaryAction: action,
      actionKey: action,
      actionTitle: ok ? 'Signed in' : 'Failed sign-in attempt',
      actionCategory: 'auth',
      actionCategoryKey: 'auth',
      partnerId: user.b2bPartnerId,
      ipAddress: ip ?? null,
    });
  }

  /** A sign-in for an address with no account: staff-side only, so guessing across many addresses is visible. */
  private recordUnknownLogin(email: string, ip?: string) {
    return this.repository.recordAuthEvent({
      loggerType: 'system',
      loggerId: 'sign-in',
      primaryAction: 'auth.login_failed',
      actionKey: 'auth.login_failed',
      actionTitle: 'Failed sign-in attempt (no such account)',
      actionCategory: 'auth',
      actionCategoryKey: 'auth',
      actionData: { email },
      ipAddress: ip ?? null,
    });
  }

  async refresh(refreshToken: string): Promise<AccessTokenResponse> {
    const payload = verifyRefreshToken(refreshToken);
    if (!payload.sid) throw new ApiError(401, SESSION_ENDED_MESSAGE);

    // The JWT is already verified above. A DB connection failure here is a
    // temporary infrastructure outage, not an auth failure — return 503 so the
    // frontend can retain the cached session instead of logging the user out.
    const session = await this.repository.findSession(payload.sid).catch(() => {
      throw new ApiError(503, 'Service temporarily unavailable');
    });
    if (!session) throw new ApiError(401, SESSION_ENDED_MESSAGE);
    const { user } = session;
    if (!user.isActive) throw new ApiError(403, 'Account is inactive');
    if (tempPasswordExpired(user)) throw new ApiError(401, TEMP_PASSWORD_EXPIRED_MESSAGE);
    // A password change or reset ends every session started before it.
    if ((payload.pwv ?? 0) !== passwordVersion(user.passwordChangedAt)) {
      throw new ApiError(401, 'Your password was changed. Please sign in again.');
    }

    const freshPayload = this.buildPayload(user);

    return {
      accessToken: signAccessToken(freshPayload, session.id),
      user: freshPayload,
    };
  }

  /** Ends the session the given tokens belong to: both tokens stop working immediately. */
  async logout(tokens: { refresh?: string; access?: string }): Promise<void> {
    const sids = new Set<string>();
    for (const [token, verify] of [[tokens.refresh, verifyRefreshToken], [tokens.access, verifyAccessToken]] as const) {
      if (!token) continue;
      try {
        const { sid } = verify(token);
        if (sid) sids.add(sid);
      } catch {
        // An invalid or expired token has no session left to end.
      }
    }
    for (const sid of sids) await this.repository.deleteSession(sid);
  }

  private async buildAuthResponse(user: any): Promise<AuthResponse> {
    const payload = this.buildPayload(user);
    const sid = await this.repository.createSession(user.id, new Date(Date.now() + SESSION_TTL_MS));

    return {
      accessToken: signAccessToken(payload, sid),
      refreshToken: signRefreshToken(payload, user.passwordChangedAt, sid),
      user: payload,
    };
  }

  private buildPayload(user: any): TokenPayload {
    return {
      userId: user.id,
      email: user.email,
      role: user.role.name,
      isSuperAdmin: user.isSuperAdmin,
    };
  }
}
