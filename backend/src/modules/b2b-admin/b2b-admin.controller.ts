import { Request, Response } from 'express';
import { B2BAdminService } from './b2b-admin.service';
import {
  ListPartnersQueryDto, PartnerParamsDto, PartnerDocParamsDto, ReviewKycDto, PartnerDecisionDto,
  CreatePartnerDto, UpdateKycDocumentDto, SaveContactsDto, UpdatePartnerDto, PartnerUserParamsDto, UpdatePartnerUserDto,
} from './dto';
import { UploadKycDocumentDto } from '../b2b-onboarding/dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { ApiError } from '../../common/exceptions/api-error';

const adminId = (req: Request): string => {
  if (!req.user) throw new ApiError(401, 'Authentication required');
  return req.user.userId;
};

export class B2BAdminController {
  constructor(private service: B2BAdminService) {}

  listPartners = async (req: Request, res: Response) => {
    const pagination = await this.service.listPartners(ListPartnersQueryDto.parse(req.query));
    SuccessResponseDto.paginated(res, { message: 'Partners retrieved successfully', pagination, req });
  };

  getPartner = async (req: Request, res: Response) => {
    const { id } = PartnerParamsDto.parse(req.params);
    SuccessResponseDto.send(res, { message: 'Partner retrieved successfully', data: await this.service.getPartner(id), req });
  };

  reviewKyc = async (req: Request, res: Response) => {
    const { id } = PartnerParamsDto.parse(req.params);
    const data = await this.service.reviewDocument(id, adminId(req), ReviewKycDto.parse(req.body));
    SuccessResponseDto.send(res, { message: 'KYC document reviewed', data, req });
  };

  uploadKycDocuments = async (req: Request, res: Response) => {
    const { id } = PartnerParamsDto.parse(req.params);
    const files = Array.isArray(req.files) ? req.files : [];
    const data = await this.service.addDocuments(id, adminId(req), UploadKycDocumentDto.parse(req.body), files);
    SuccessResponseDto.created(res, { message: 'KYC documents uploaded', data, req });
  };

  updateKycDocument = async (req: Request, res: Response) => {
    const { id, docId } = PartnerDocParamsDto.parse(req.params);
    const data = await this.service.updateDocument(id, docId, adminId(req), UpdateKycDocumentDto.parse(req.body), req.file);
    SuccessResponseDto.send(res, { message: 'KYC document updated', data, req });
  };

  updatePartner = async (req: Request, res: Response) => {
    const { id } = PartnerParamsDto.parse(req.params);
    const data = await this.service.updatePartner(id, adminId(req), UpdatePartnerDto.parse(req.body));
    SuccessResponseDto.send(res, { message: 'Agency details updated', data, req });
  };

  updatePartnerUser = async (req: Request, res: Response) => {
    const { id, userId } = PartnerUserParamsDto.parse(req.params);
    const data = await this.service.updatePartnerUser(id, userId, adminId(req), UpdatePartnerUserDto.parse(req.body));
    SuccessResponseDto.send(res, { message: 'User updated', data, req });
  };

  saveContacts = async (req: Request, res: Response) => {
    const { id } = PartnerParamsDto.parse(req.params);
    const data = await this.service.saveContacts(id, adminId(req), SaveContactsDto.parse(req.body));
    SuccessResponseDto.send(res, { message: 'Contacts saved', data, req });
  };

  createPartner = async (req: Request, res: Response) => {
    const data = await this.service.createPartner(adminId(req), CreatePartnerDto.parse(req.body));
    SuccessResponseDto.created(res, { message: 'Partner created', data, req });
  };

  decide = async (req: Request, res: Response) => {
    const { id } = PartnerParamsDto.parse(req.params);
    const data = await this.service.decide(id, adminId(req), PartnerDecisionDto.parse(req.body));
    SuccessResponseDto.send(res, { message: 'Partner updated', data, req });
  };

  downloadKycDocument = async (req: Request, res: Response) => {
    const { id, docId } = PartnerDocParamsDto.parse(req.params);
    const { absolutePath, fileName } = await this.service.getKycFile(id, docId);
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(absolutePath, { headers: { 'Content-Disposition': `inline; filename="${fileName}"` } });
  };
}
