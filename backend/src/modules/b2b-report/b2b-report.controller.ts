import { Request, Response } from 'express';
import { B2BReportService } from './b2b-report.service';
import { BookingsExportQueryDto, DepartureParamsDto, DepartureReportQueryDto, PartnerSummaryParamsDto, ReportPeriodDto } from './dto';
import { ApiError } from '../../common/exceptions/api-error';
import { hasPermission } from '../../common/guards/permission.guard';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';

const sendCsv = (res: Response, filename: string, csv: string, truncated = false) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  if (truncated) res.setHeader('X-Export-Truncated', 'true');
  res.send(csv);
};

export class B2BReportController {
  constructor(private service: B2BReportService) {}

  overview = async (req: Request, res: Response) => {
    SuccessResponseDto.send(res, { message: 'Overview retrieved', data: await this.service.overview(ReportPeriodDto.parse(req.query)), req });
  };

  partnerSummary = async (req: Request, res: Response) => {
    if (!req.user) throw new ApiError(401, 'Authentication required');
    const { id } = PartnerSummaryParamsDto.parse(req.params);
    const access = { finance: hasPermission(req.user, 'read:b2b_finance'), bookings: hasPermission(req.user, 'read:b2b_booking') };
    SuccessResponseDto.send(res, { message: 'Partner summary retrieved', data: await this.service.partnerSummary(id, access), req });
  };

  departures = async (req: Request, res: Response) => {
    SuccessResponseDto.send(res, { message: 'Departures retrieved', data: await this.service.departures(DepartureReportQueryDto.parse(req.query)), req });
  };

  manifest = async (req: Request, res: Response) => {
    const { csv, filename } = await this.service.manifestCsv(DepartureParamsDto.parse(req.params).id);
    sendCsv(res, filename, csv);
  };

  bookingsCsv = async (req: Request, res: Response) => {
    const { csv, truncated } = await this.service.bookingsCsv(BookingsExportQueryDto.parse(req.query));
    sendCsv(res, `b2b-bookings-${new Date().toISOString().slice(0, 10)}.csv`, csv, truncated);
  };
}
