import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { ApiError } from '../../common/exceptions/api-error';
import { REFRESH_TOKEN_COOKIE, refreshCookieOptions } from '../../common/utils/refresh-cookie';

export class AuthController {
  constructor(private authService: AuthService) {}

  login = async (req: Request, res: Response) => {
    const dto = LoginDto.parse(req.body);
    const result = await this.authService.login(dto, req.ip);

    res.cookie(REFRESH_TOKEN_COOKIE, result.refreshToken, refreshCookieOptions);

    SuccessResponseDto.send(res, {
      message: 'Login successful',
      data: { accessToken: result.accessToken, user: result.user },
      req,
    });
  };

  refresh = async (req: Request, res: Response) => {
    const token = req.cookies?.[REFRESH_TOKEN_COOKIE];
    if (!token) throw new ApiError(401, 'Refresh token missing');

    const result = await this.authService.refresh(token);

    SuccessResponseDto.send(res, {
      message: 'Token refreshed successfully',
      data: result,
      req,
    });
  };

  logout = async (req: Request, res: Response) => {
    const bearer = req.headers.authorization;
    await this.authService.logout({
      refresh: req.cookies?.[REFRESH_TOKEN_COOKIE],
      access: bearer?.startsWith('Bearer ') ? bearer.slice(7) : undefined,
    });
    res.clearCookie(REFRESH_TOKEN_COOKIE, { path: refreshCookieOptions.path });

    SuccessResponseDto.send(res, {
      message: 'Logged out successfully',
      req,
    });
  };

  me = async (req: Request, res: Response) => {
    SuccessResponseDto.send(res, {
      message: 'User profile fetched',
      data: req.user,
      req,
    });
  };
}
