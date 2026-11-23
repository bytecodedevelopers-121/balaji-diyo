import { Request, Response } from 'express';
import { B2BReportService } from './b2b-report.service';
import { BookingsExportQueryDto, DepartureParamsDto, DepartureReportQueryDto, ReportPeriodDto } from './dto';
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
