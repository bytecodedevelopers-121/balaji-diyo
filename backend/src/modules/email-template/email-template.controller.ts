import { Request, Response } from 'express';
import { ApiError } from '../../common/exceptions/api-error';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { EmailContentDto, ListDeliveriesQueryDto, ResetEmailTemplateDto, UpdateEmailTemplateDto } from './dto';
import { EmailTemplateService } from './email-template.service';

const currentUser = (req: Request) => {
  if (!req.user) throw new ApiError(401, 'Authentication required');
  return req.user;
};

export class EmailTemplateController {
  constructor(private service: EmailTemplateService) {}

  findAll = async (req: Request, res: Response) => {
    SuccessResponseDto.send(res, { message: 'Email templates retrieved successfully', data: await this.service.findAll(), req });
  };

  findByKey = async (req: Request, res: Response) => {
    SuccessResponseDto.send(res, { message: 'Email template retrieved successfully', data: await this.service.findByKey(req.params.key as string), req });
  };

  update = async (req: Request, res: Response) => {
    const dto = UpdateEmailTemplateDto.parse(req.body);
    const data = await this.service.update(req.params.key as string, dto, currentUser(req).userId);
    SuccessResponseDto.send(res, { message: 'Email template saved', data, req });
  };

  reset = async (req: Request, res: Response) => {
    const { version } = ResetEmailTemplateDto.parse(req.body);
    const data = await this.service.reset(req.params.key as string, version, currentUser(req).userId);
    SuccessResponseDto.send(res, { message: 'Default wording restored', data, req });
  };

  preview = async (req: Request, res: Response) => {
    const dto = EmailContentDto.parse(req.body);
    SuccessResponseDto.send(res, { message: 'Preview ready', data: this.service.preview(req.params.key as string, dto), req });
  };

  sendTest = async (req: Request, res: Response) => {
    const dto = EmailContentDto.parse(req.body);
    const { email } = currentUser(req);
    await this.service.sendTest(req.params.key as string, dto, email);
    SuccessResponseDto.send(res, { message: `Test email sent to ${email}`, req });
  };

  findDeliveries = async (req: Request, res: Response) => {
    const dto = ListDeliveriesQueryDto.parse(req.query);
    SuccessResponseDto.send(res, { message: 'Deliveries retrieved successfully', data: await this.service.findDeliveries(dto), req });
  };

  retryDelivery = async (req: Request, res: Response) => {
    await this.service.retryDelivery(req.params.id as string);
    SuccessResponseDto.send(res, { message: 'Email queued again', req });
  };
}
