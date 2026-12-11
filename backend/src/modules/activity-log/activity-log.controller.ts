import { Request, Response } from 'express';
import { ActivityLogService } from './activity-log.service';
import { GetActivityLogsDto } from './dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';

export class ActivityLogController {
  constructor(private service: ActivityLogService) {}

  findAll = async (req: Request, res: Response) => {
    const dto = GetActivityLogsDto.parse(req.query);
    const result = await this.service.findAll(dto);

    SuccessResponseDto.send(res, { message: 'Activity logs retrieved successfully', data: result, req });
  };

  exportCsv = async (req: Request, res: Response) => {
    const csv = await this.service.exportCsv(GetActivityLogsDto.parse(req.query));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(csv);
  };

  findById = async (req: Request, res: Response) => {
    const result = await this.service.findById(req.params.id as string);

    SuccessResponseDto.send(res, { message: 'Activity log retrieved successfully', data: result, req });
  };
}
