import type { UsdRates } from '../../lib/exchange-rate';
import type { Dec } from '../b2b-common/b2b-money';

export type RateSource = 'AGENT_PRICE' | 'TIER_PRICE_GROUP' | 'DEPARTURE_DEFAULT' | 'PACKAGE_DEFAULT' | 'PACKAGE_B2B_NET';
export type BaseRateSource = Exclude<RateSource, 'AGENT_PRICE' | 'PACKAGE_B2B_NET'>;

export interface PriceGroupData {
  minPeople: number;
  maxPeople: number;
  unitPrice: Dec;
  offerUnitPrice: Dec | null;
  isDefault: boolean;
}

export interface PackageData { price: Dec; discount: Dec | null; b2bNetPrice?: Dec | null }
export interface DepartureData { departureDate: Date; departureCost: Dec; cutoffHours: number; departureStatus: string }

export interface PolicyIssue { code: string; message: string }

export interface RateInput {
  pkg: PackageData;
  priceGroups: PriceGroupData[];
  departure: DepartureData | null;
  travelDate: Date;
  paxCount: number;
  now: Date;
  /** The agency's wallet/ledger currency. Every amount in the result is in it. */
  settlementCurrency: string;
  /** Per-person USD price the admin assigned to this agency for this package, if any. */
  agentUnitPriceUsd: Dec | null;
  /** Live USD→NPR/INR rates; needed only to convert `agentUnitPriceUsd` for an NPR / INR agency. */
  fx: UsdRates | null;
}

/** Every price is NET: what the agency pays per person. */
export interface RateResult {
  eligible: boolean;
  reasons: PolicyIssue[]; // hard blockers
  warnings: PolicyIssue[]; // soft notices
  rateSource: RateSource;
  baseRateSource: BaseRateSource;
  currency: string; // currency of every amount below
  unitPrice: Dec;
  paxCount: number;
  grossAmount: Dec; // = netPayable
  netPayable: Dec;
  cutoffAt: Date | null;
  cutoffHours: number | null;
  /** AGENT_PRICE only: the agency's USD price per person, before conversion. */
  agentUnitPriceUsd: Dec | null;
  /** USD→currency rate applied to the agency's USD price (null = no conversion). */
  exchangeRate: Dec | null;
}
