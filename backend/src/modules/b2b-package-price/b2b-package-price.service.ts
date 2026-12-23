import { ApiError } from '../../common/exceptions/api-error';
import { tryGetUsdRates, type UsdRates } from '../../lib/exchange-rate';
import { buildAuditEntry } from '../b2b-common/b2b-audit';
import { fxView, priceInAllCurrencies } from '../b2b-common/b2b-fx';
import type { Dec } from '../b2b-common/b2b-money';
import { B2BPackagePriceRepository } from './b2b-package-price.repository';
import type { SavePackageAgentPricesDtoType, SavePackagePricesDtoType } from './b2b-package-price.dto';

/** A stored USD price with its live NPR / INR equivalents (read-only; derived, never stored). */
const withConversions = <T extends { priceUsd: Dec }>(row: T, fx: UsdRates | null) => ({
  ...row,
  converted: priceInAllCurrencies(row.priceUsd, fx).filter((p) => p.currency !== 'USD').map(({ currency, price, rate }) => ({ currency, price, rate })),
});

export class B2BPackagePriceService {
  constructor(private repository: B2BPackagePriceRepository) {}

  private async assertPartner(partnerId: string) {
    if (!(await this.repository.findPartner(partnerId))) throw new ApiError(404, 'Partner not found');
  }

  private async partnerView(partnerId: string) {
    const [rows, fx] = await Promise.all([this.repository.listForPartner(partnerId), tryGetUsdRates()]);
    return { items: rows.map((r) => withConversions(r, fx)), fx: fxView(fx) };
  }

  async list(partnerId: string) {
    await this.assertPartner(partnerId);
    return this.partnerView(partnerId);
  }

  async save(partnerId: string, adminId: string, dto: SavePackagePricesDtoType) {
    await this.assertPartner(partnerId);
    const packageIds = dto.prices.map((r) => r.packageId);
    if (new Set(packageIds).size !== packageIds.length) throw new ApiError(400, 'Duplicate package in request');
    if ((await this.repository.countPackages(packageIds)) !== packageIds.length) throw new ApiError(404, 'One or more packages not found');

    await this.repository.save(partnerId, dto.prices, buildAuditEntry({
      actorType: 'admin', actorId: adminId, action: 'partner_package_price.saved', title: 'Agent package prices saved', category: 'b2b_partner', categoryId: partnerId,
      data: { currency: 'USD', changes: dto.prices.map((r) => ({ packageId: r.packageId, priceUsd: r.priceUsd === null ? null : r.priceUsd.toString() })) },
    }));
    return this.partnerView(partnerId);
  }

  private async assertPackage(packageId: string) {
    if (!(await this.repository.findPackage(packageId))) throw new ApiError(404, 'Package not found');
  }

  private async packageView(packageId: string) {
    const [rows, fx] = await Promise.all([this.repository.listForPackage(packageId), tryGetUsdRates()]);
    return { items: rows.map((r) => withConversions(r, fx)), fx: fxView(fx) };
  }

  async listForPackage(packageId: string) {
    await this.assertPackage(packageId);
    return this.packageView(packageId);
  }

  async saveForPackage(packageId: string, adminId: string, dto: SavePackageAgentPricesDtoType) {
    await this.assertPackage(packageId);
    const partnerIds = dto.prices.map((r) => r.partnerId);
    if (new Set(partnerIds).size !== partnerIds.length) throw new ApiError(400, 'Duplicate agency in request');
    if ((await this.repository.countPartners(partnerIds)) !== partnerIds.length) throw new ApiError(404, 'One or more agencies not found');

    await this.repository.saveForPackage(packageId, dto.prices, buildAuditEntry({
      actorType: 'admin', actorId: adminId, action: 'partner_package_price.saved', title: 'Agent package prices saved', category: 'b2b_contract', categoryId: packageId,
      data: { packageId, currency: 'USD', changes: dto.prices.map((r) => ({ partnerId: r.partnerId, priceUsd: r.priceUsd === null ? null : r.priceUsd.toString() })) },
    }));
    return this.packageView(packageId);
  }
}
