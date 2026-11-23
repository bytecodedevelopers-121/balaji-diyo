import { Request, Response } from 'express';
import { B2BAccountService } from './b2b-account.service';
import { ForgotPasswordDto, ResetPasswordDto } from './dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';

export class B2BAccountController {
  constructor(private service: B2BAccountService) {}

  forgot = async (req: Request, res: Response) => {
    await this.service.requestReset(ForgotPasswordDto.parse(req.body).email);
    SuccessResponseDto.send(res, { message: 'If that email belongs to a partner account, a reset link is on its way.', data: null, req });
  };

  reset = async (req: Request, res: Response) => {
    const { token, newPassword } = ResetPasswordDto.parse(req.body);
    await this.service.reset(token, newPassword);
    SuccessResponseDto.send(res, { message: 'Password updated. You can now sign in.', data: null, req });
  };
}
