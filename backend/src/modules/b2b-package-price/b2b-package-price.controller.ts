import { Request, Response } from 'express';
import { B2BPackagePriceService } from './b2b-package-price.service';
import { PackageParamsDto, PartnerParamsDto, SavePackageAgentPricesDto, SavePackagePricesDto } from './b2b-package-price.dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { ApiError } from '../../common/exceptions/api-error';

export class B2BPackagePriceController {
  constructor(private service: B2BPackagePriceService) {}

  list = async (req: Request, res: Response) => {
    const { id } = PartnerParamsDto.parse(req.params);
    SuccessResponseDto.send(res, { message: 'Agent package prices retrieved', data: await this.service.list(id), req });
  };

  save = async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, 'Authentication required');
    const { id } = PartnerParamsDto.parse(req.params);
    const data = await this.service.save(id, req.user.userId, SavePackagePricesDto.parse(req.body));
    SuccessResponseDto.send(res, { message: 'Agent package prices saved', data, req });
  };

  listForPackage = async (req: Request, res: Response) => {
    const { packageId } = PackageParamsDto.parse(req.params);
    SuccessResponseDto.send(res, { message: 'Agent package prices retrieved', data: await this.service.listForPackage(packageId), req });
  };

  saveForPackage = async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, 'Authentication required');
    const { packageId } = PackageParamsDto.parse(req.params);
    const data = await this.service.saveForPackage(packageId, req.user.userId, SavePackageAgentPricesDto.parse(req.body));
    SuccessResponseDto.send(res, { message: 'Agent package prices saved', data, req });
  };
}
