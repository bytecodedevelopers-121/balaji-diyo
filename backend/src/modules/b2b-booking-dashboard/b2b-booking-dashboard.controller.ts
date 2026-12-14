import { Request, Response } from 'express';
import { B2BBookingDashboardService } from './b2b-booking-dashboard.service';
import { DashboardAgenciesQueryDto, DashboardBookingsQueryDto, PartnerIdParamsDto } from './b2b-booking-dashboard.dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';

export class B2BBookingDashboardController {
  constructor(private service: B2BBookingDashboardService) {}

  agencies = async (req: Request, res: Response) => {
    const pagination = await this.service.agencies(DashboardAgenciesQueryDto.parse(req.query));
    SuccessResponseDto.paginated(res, { message: 'Agencies retrieved successfully', pagination, req });
  };

  agencyBookings = async (req: Request, res: Response) => {
    const { partnerId } = PartnerIdParamsDto.parse(req.params);
    const data = await this.service.agencyBookings(partnerId, DashboardBookingsQueryDto.parse(req.query));
    SuccessResponseDto.send(res, { message: 'Agency bookings retrieved successfully', data, req });
  };

  destinations = async (req: Request, res: Response) => {
    SuccessResponseDto.send(res, { message: 'Destinations retrieved successfully', data: await this.service.destinations(), req });
  };
}
