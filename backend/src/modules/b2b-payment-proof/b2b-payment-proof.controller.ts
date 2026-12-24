import { Request, Response } from 'express';
import { B2BPaymentProofService } from './b2b-payment-proof.service';
import { ApproveProofDto, ProofListQueryDto, ProofParamsDto, RejectProofDto, SubmitProofDto } from './dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { ApiError } from '../../common/exceptions/api-error';
import { partnerScope } from '../../common/guards/b2b.guard';

const adminId = (req: Request): string => {
  if (!req.user) throw new ApiError(401, 'Authentication required');
  return req.user.userId;
};

const sendFile = (res: Response, file: { absolutePath: string; fileName: string }) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(file.absolutePath, { headers: { 'Content-Disposition': `inline; filename="${file.fileName}"` } });
};

export class B2BPaymentProofController {
  constructor(private service: B2BPaymentProofService) {}

  // ── partner ──
  instructions = async (req: Request, res: Response) => {
    const { partnerId } = partnerScope(req.user);
    SuccessResponseDto.send(res, { message: 'Payment instructions retrieved', data: await this.service.instructions(partnerId), req });
  };

  submit = async (req: Request, res: Response) => {
    const s = partnerScope(req.user);
    const file = Array.isArray(req.files) ? req.files[0] : req.file;
    const data = await this.service.submit(s.partnerId, { userId: s.userId }, SubmitProofDto.parse(req.body), file);
    SuccessResponseDto.created(res, { message: 'Payment submitted for verification', data, req });
  };

  listMine = async (req: Request, res: Response) => {
    const { partnerId } = partnerScope(req.user);
    const pagination = await this.service.listMine(partnerId, ProofListQueryDto.parse(req.query));
    SuccessResponseDto.paginated(res, { message: 'Payment proofs retrieved successfully', pagination, req });
  };

  myFile = async (req: Request, res: Response) => {
    const { partnerId } = partnerScope(req.user);
    sendFile(res, await this.service.getMyFile(partnerId, ProofParamsDto.parse(req.params).id));
  };

  // ── staff ──
  list = async (req: Request, res: Response) => {
    const pagination = await this.service.list(ProofListQueryDto.parse(req.query));
    SuccessResponseDto.paginated(res, { message: 'Payment proofs retrieved successfully', pagination, req });
  };

  get = async (req: Request, res: Response) => {
    SuccessResponseDto.send(res, { message: 'Payment proof retrieved', data: await this.service.get(ProofParamsDto.parse(req.params).id), req });
  };

  file = async (req: Request, res: Response) => {
    sendFile(res, await this.service.getFile(ProofParamsDto.parse(req.params).id));
  };

  approve = async (req: Request, res: Response) => {
    const data = await this.service.approve(adminId(req), ProofParamsDto.parse(req.params).id, ApproveProofDto.parse(req.body ?? {}));
    SuccessResponseDto.send(res, { message: 'Payment verified and credited to the wallet', data, req });
  };

  reject = async (req: Request, res: Response) => {
    const data = await this.service.reject(adminId(req), ProofParamsDto.parse(req.params).id, RejectProofDto.parse(req.body ?? {}));
    SuccessResponseDto.send(res, { message: 'Payment rejected', data, req });
  };
}
