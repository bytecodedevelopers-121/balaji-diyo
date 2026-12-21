import { Request, Response } from 'express';
import { B2BOnboardingService } from './b2b-onboarding.service';
import { KycDocumentParamsDto } from './dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { partnerScope } from '../../common/guards/b2b.guard';

export class B2BOnboardingController {
  constructor(private service: B2BOnboardingService) {}

  me = async (req: Request, res: Response) => {
    const { partnerId, b2bRole } = partnerScope(req.user);
    const data = await this.service.getMyPartner(partnerId, b2bRole);
    SuccessResponseDto.send(res, { message: 'Partner profile retrieved', data, req });
  };

  downloadKycDocument = async (req: Request, res: Response) => {
    const { partnerId } = partnerScope(req.user);
    const { docId } = KycDocumentParamsDto.parse(req.params);
    const { absolutePath, fileName } = await this.service.getMyKycFile(partnerId, docId);
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(absolutePath, { headers: { 'Content-Disposition': `inline; filename="${fileName}"` } });
  };
}
