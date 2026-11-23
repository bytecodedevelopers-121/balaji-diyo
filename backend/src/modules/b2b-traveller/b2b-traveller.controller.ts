import { Request, Response } from 'express';
import { B2BTravellerService } from './b2b-traveller.service';
import { ClientParamsDto, ClientsQueryDto, DocumentParamsDto, TravellerParamsDto, UpdateTravellerDto, UploadDocumentDto } from './dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { partnerScope } from '../../common/guards/b2b.guard';

const sendFile = (res: Response, file: { absolutePath: string; fileName: string }) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(file.absolutePath, { headers: { 'Content-Disposition': `inline; filename="${file.fileName}"` } });
};

export class B2BTravellerController {
  constructor(private service: B2BTravellerService) {}

  update = async (req: Request, res: Response) => {
    const { partnerId, userId } = partnerScope(req.user);
    const { id, travellerId } = TravellerParamsDto.parse(req.params);
    const data = await this.service.updateTraveller(partnerId, userId, id, travellerId, UpdateTravellerDto.parse(req.body));
    SuccessResponseDto.send(res, { message: 'Pilgrim details updated', data, req });
  };

  upload = async (req: Request, res: Response) => {
    const { partnerId, userId } = partnerScope(req.user);
    const { id, travellerId } = TravellerParamsDto.parse(req.params);
    const { docType } = UploadDocumentDto.parse(req.body);
    const file = Array.isArray(req.files) ? req.files[0] : req.file;
    const data = await this.service.uploadDocument(partnerId, userId, id, travellerId, docType, file);
    SuccessResponseDto.created(res, { message: 'Document uploaded', data, req });
  };

  remove = async (req: Request, res: Response) => {
    const { partnerId, userId } = partnerScope(req.user);
    const { id, travellerId, docId } = DocumentParamsDto.parse(req.params);
    await this.service.deleteDocument(partnerId, userId, id, travellerId, docId);
    SuccessResponseDto.send(res, { message: 'Document removed', data: null, req });
  };

  file = async (req: Request, res: Response) => {
    const { partnerId } = partnerScope(req.user);
    const { id, travellerId, docId } = DocumentParamsDto.parse(req.params);
    sendFile(res, await this.service.getDocumentFile(partnerId, id, travellerId, docId));
  };

  adminFile = async (req: Request, res: Response) => {
    const { id, travellerId, docId } = DocumentParamsDto.parse(req.params);
    sendFile(res, await this.service.getDocumentFile(null, id, travellerId, docId));
  };

  clients = async (req: Request, res: Response) => {
    const { partnerId } = partnerScope(req.user);
    const pagination = await this.service.listClients(partnerId, ClientsQueryDto.parse(req.query));
    SuccessResponseDto.paginated<unknown>(res, { message: 'Clients retrieved successfully', pagination, req });
  };

  client = async (req: Request, res: Response) => {
    const { partnerId } = partnerScope(req.user);
    SuccessResponseDto.send(res, { message: 'Client retrieved', data: await this.service.getClient(partnerId, ClientParamsDto.parse(req.params).id), req });
  };
}
