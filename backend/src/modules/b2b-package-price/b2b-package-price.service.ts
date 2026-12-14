import { ApiError } from '../../common/exceptions/api-error';
import { buildAuditEntry } from '../b2b-common/b2b-audit';
import { B2BPackagePriceRepository } from './b2b-package-price.repository';
import type { SavePackagePricesDtoType } from './b2b-package-price.dto';

export class B2BPackagePriceService {
  constructor(private repository: B2BPackagePriceRepository) {}

  private async assertPartner(partnerId: string) {
    if (!(await this.repository.findPartner(partnerId))) throw new ApiError(404, 'Partner not found');
  }

  async list(partnerId: string) {
    await this.assertPartner(partnerId);
    return this.repository.listForPartner(partnerId);
  }

  async save(partnerId: string, adminId: string, dto: SavePackagePricesDtoType) {
    await this.assertPartner(partnerId);
    const seen = new Set<string>();
    for (const r of dto.prices) {
      const key = `${r.packageId}:${r.currency}`;
      if (seen.has(key)) throw new ApiError(400, 'Duplicate package/currency in request');
      seen.add(key);
    }
    const packageIds = [...new Set(dto.prices.map((r) => r.packageId))];
    if ((await this.repository.countPackages(packageIds)) !== packageIds.length) throw new ApiError(404, 'One or more packages not found');

    await this.repository.save(partnerId, dto.prices, buildAuditEntry({
      actorType: 'admin', actorId: adminId, action: 'partner_package_price.saved', title: 'Agent package prices saved', category: 'b2b_partner', categoryId: partnerId,
      data: { changes: dto.prices.map((r) => ({ ...r, price: r.price === null ? null : r.price.toString() })) },
    }));
    return this.repository.listForPartner(partnerId);
  }
}
