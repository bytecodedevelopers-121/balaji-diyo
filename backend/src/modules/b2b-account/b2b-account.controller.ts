import { Request, Response } from 'express';
import { z } from 'zod';
import { B2BAccountService } from './b2b-account.service';
import { ResetPasswordDto } from './dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { ApiError } from '../../common/exceptions/api-error';

const IssueParams = z.object({ id: z.string().min(1).max(64), userId: z.string().min(1).max(64) });

export class B2BAccountController {
  constructor(private service: B2BAccountService) {}

  /** Staff: issue a one-time password-reset link for an agency user. */
  issueReset = async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, 'Authentication required');
    const { id, userId } = IssueParams.parse(req.params);
    const data = await this.service.issueReset(req.user.userId, id, userId);
    SuccessResponseDto.send(res, { message: 'Reset link created', data, req });
  };

  /** Public: consumes the one-time link. */
  reset = async (req: Request, res: Response) => {
    const { token, newPassword } = ResetPasswordDto.parse(req.body);
    await this.service.reset(token, newPassword);
    SuccessResponseDto.send(res, { message: 'Password updated. You can now sign in.', data: null, req });
  };
}
