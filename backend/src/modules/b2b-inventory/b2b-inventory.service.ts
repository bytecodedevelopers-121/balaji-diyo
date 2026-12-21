import { ApiError } from '../../common/exceptions/api-error';
import { B2BInventoryRepository } from './b2b-inventory.repository';
import { computeAvailability, type Availability } from './availability';

export class B2BInventoryService {
  constructor(private repository: B2BInventoryRepository) {}

  async getAvailability(partnerId: string, departureId: string, now = new Date()): Promise<Availability> {
    const dep = await this.repository.findDepartureSnapshot(departureId);
    if (!dep) throw new ApiError(404, 'Departure not found');
    return computeAvailability(dep, dep.allotments, partnerId, now);
  }
}
