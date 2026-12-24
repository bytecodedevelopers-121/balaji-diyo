import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { AuthRepository } from './auth.repository';
import { AccessTokenResponse, AuthResponse, TokenPayload } from './types';
import { ApiError } from '../../common/exceptions/api-error';
import { RegisterDtoType } from './dto/register.dto';
import { LoginDtoType } from './dto/login.dto';
import { verifyRefreshToken } from '../../common/utils/jwt';
import { TEMP_PASSWORD_EXPIRED_MESSAGE } from '../../common/guards/jwt.guard';

/** A temporary password that was never replaced stops working at its expiry. */
const tempPasswordExpired = (u: { mustChangePassword: boolean; tempPasswordExpiresAt: Date | null }) =>
  u.mustChangePassword && !!u.tempPasswordExpiresAt && u.tempPasswordExpiresAt.getTime() <= Date.now();

export class AuthService {
  constructor(private repository: AuthRepository) {}

  async register(dto: RegisterDtoType): Promise<AuthResponse> {
    const existing = await this.repository.findByEmail(dto.email);
    if (existing) throw new ApiError(409, 'User already exists');

    const user = await this.repository.createUser(dto);

    return this.buildAuthResponse(user);
  }

  async login(dto: LoginDtoType, ip?: string): Promise<AuthResponse> {
    const user = await this.repository.findByEmail(dto.email);
    if (!user) throw new ApiError(401, 'Invalid credentials');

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

  async refresh(refreshToken: string): Promise<AccessTokenResponse> {
    const payload = verifyRefreshToken(refreshToken);

    // The JWT is already verified above. A DB connection failure here is a
    // temporary infrastructure outage, not an auth failure — return 503 so the
    // frontend can retain the cached session instead of logging the user out.
    const user = await this.repository.findById(payload.userId).catch(() => {
      throw new ApiError(503, 'Service temporarily unavailable');
    });
    if (!user) throw new ApiError(401, 'User not found');
    if (!user.isActive) throw new ApiError(403, 'Account is inactive');
    if (tempPasswordExpired(user)) throw new ApiError(401, TEMP_PASSWORD_EXPIRED_MESSAGE);

    const freshPayload = this.buildPayload(user);

    return {
      accessToken: this.signAccessToken(freshPayload),
      user: freshPayload,
    };
  }

  private buildAuthResponse(user: any): AuthResponse {
    const payload = this.buildPayload(user);

    return {
      accessToken: this.signAccessToken(payload),
      refreshToken: this.signRefreshToken(payload),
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

  private signAccessToken(payload: TokenPayload): string {
    return jwt.sign(payload, process.env.JWT_SECRET!, {
      expiresIn: '15m',
    });
  }

  private signRefreshToken(payload: TokenPayload): string {
    return jwt.sign(payload, process.env.JWT_REFRESH_SECRET!, {
      expiresIn: '7d',
    });
  }
}
