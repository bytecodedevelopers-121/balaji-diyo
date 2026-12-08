import { Request, Response } from 'express';
import { B2BAuditLogService } from './b2b-audit-log.service';
import { AuditLogQueryDto } from './dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { partnerScope } from '../../common/guards/b2b.guard';

const canViewAll = (req: Request): boolean => (req.user?.permissions ?? []).includes('read:portal_audit');

export class B2BAuditLogController {
  constructor(private service: B2BAuditLogService) {}

  list = async (req: Request, res: Response) => {
    const { partnerId, userId } = partnerScope(req.user);
    const data = await this.service.list(partnerId, userId, canViewAll(req), AuditLogQueryDto.parse(req.query));
    SuccessResponseDto.send(res, { message: 'Audit log retrieved successfully', data, req });
  };

  exportCsv = async (req: Request, res: Response) => {
    const { partnerId, userId } = partnerScope(req.user);
    const csv = await this.service.exportCsv(partnerId, userId, canViewAll(req), AuditLogQueryDto.parse(req.query));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(csv);
  };
}
