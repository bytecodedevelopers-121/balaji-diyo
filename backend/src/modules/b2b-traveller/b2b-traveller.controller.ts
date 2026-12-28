import path from 'path';
import { Request, Response } from 'express';
import { B2BTravellerService } from './b2b-traveller.service';
import { UpdateTravellerDto, ClientParamsDto, ClientsQueryDto, DocumentParamsDto, TravellerParamsDto, UploadDocumentDto } from './dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { partnerScope } from '../../common/guards/b2b.guard';

/** Types a browser can show safely. Agencies can upload any file, so the rest (HTML, SVG, Office…) is download-only. */
const INLINE_EXT = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp']);

const sendFile = (res: Response, file: { absolutePath: string; fileName: string }) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const inline = INLINE_EXT.has(path.extname(file.absolutePath).toLowerCase());
  if (!inline) res.setHeader('Content-Type', 'application/octet-stream');
  res.sendFile(file.absolutePath, { headers: { 'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${file.fileName}"` } });
};

export class B2BTravellerController {
  constructor(private service: B2BTravellerService) {}

  update = async (req: Request, res: Response) => {
    const s = partnerScope(req.user);
    const { id, travellerId } = TravellerParamsDto.parse(req.params);
    const data = await this.service.updateTraveller(s.partnerId, s.userId, id, travellerId, UpdateTravellerDto.parse(req.body));
    SuccessResponseDto.send(res, { message: 'Pilgrim details updated', data, req });
  };

  upload = async (req: Request, res: Response) => {
    const s = partnerScope(req.user);
    const { id, travellerId } = TravellerParamsDto.parse(req.params);
    const doc = UploadDocumentDto.parse(req.body);
    const file = Array.isArray(req.files) ? req.files[0] : req.file;
    const data = await this.service.uploadDocument(s.partnerId, s.userId, id, travellerId, doc, file);
    SuccessResponseDto.created(res, { message: 'Document uploaded', data, req });
  };

  remove = async (req: Request, res: Response) => {
    const s = partnerScope(req.user);
    const { id, travellerId, docId } = DocumentParamsDto.parse(req.params);
    await this.service.deleteDocument(s.partnerId, s.userId, id, travellerId, docId);
    SuccessResponseDto.send(res, { message: 'Document removed', data: null, req });
  };

  file = async (req: Request, res: Response) => {
    const s = partnerScope(req.user);
    const { id, travellerId, docId } = DocumentParamsDto.parse(req.params);
    sendFile(res, await this.service.getDocumentFile(s.partnerId, id, travellerId, docId));
  };

  adminFile = async (req: Request, res: Response) => {
    const { id, travellerId, docId } = DocumentParamsDto.parse(req.params);
    sendFile(res, await this.service.getDocumentFile(null, id, travellerId, docId));
  };

  clients = async (req: Request, res: Response) => {
    const s = partnerScope(req.user);
    const pagination = await this.service.listClients(s.partnerId, ClientsQueryDto.parse(req.query));
    SuccessResponseDto.paginated<unknown>(res, { message: 'Clients retrieved successfully', pagination, req });
  };

  updateClient = async (req: Request, res: Response) => {
    const s = partnerScope(req.user);
    const data = await this.service.updateClient(s.partnerId, s.userId, ClientParamsDto.parse(req.params).id, UpdateTravellerDto.parse(req.body));
    SuccessResponseDto.send(res, { message: 'Client updated', data, req });
  };

  archiveClient = async (req: Request, res: Response) => {
    const s = partnerScope(req.user);
    SuccessResponseDto.send(res, { message: 'Client archived', data: await this.service.archiveClient(s.partnerId, s.userId, ClientParamsDto.parse(req.params).id), req });
  };

  restoreClient = async (req: Request, res: Response) => {
    const s = partnerScope(req.user);
    SuccessResponseDto.send(res, { message: 'Client restored', data: await this.service.restoreClient(s.partnerId, s.userId, ClientParamsDto.parse(req.params).id), req });
  };

  deleteClient = async (req: Request, res: Response) => {
    const s = partnerScope(req.user);
    await this.service.deleteClient(s.partnerId, s.userId, ClientParamsDto.parse(req.params).id);
    SuccessResponseDto.send(res, { message: 'Client deleted', data: null, req });
  };

  client = async (req: Request, res: Response) => {
    const s = partnerScope(req.user);
    SuccessResponseDto.send(res, { message: 'Client retrieved', data: await this.service.getClient(s.partnerId, ClientParamsDto.parse(req.params).id), req });
  };
}
