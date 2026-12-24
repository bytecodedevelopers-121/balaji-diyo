import { Prisma } from '@prisma/client';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { B2BWalletAdminRepository } from './b2b-wallet-admin.repository';
import { splitDues } from '../b2b-finance/dues';
import type { GlobalLedgerQueryDtoType, WalletListQueryDtoType } from './dto';

const FLOW_WINDOW_DAYS = 30;

const ORDER: Record<WalletListQueryDtoType['sort'], Prisma.B2BPartnerOrderByWithRelationInput[]> = {
  balance_desc: [{ walletBalance: 'desc' }, { legalName: 'asc' }],
  balance_asc: [{ walletBalance: 'asc' }, { legalName: 'asc' }],
  name: [{ legalName: 'asc' }],
  recent: [{ createdAt: 'desc' }],
};

const BALANCE: Record<NonNullable<WalletListQueryDtoType['balance']>, Prisma.DecimalFilter> = {
  positive: { gt: 0 },
  zero: { equals: 0 },
  negative: { lt: 0 },
};

const partnerSearch = (q: string): Prisma.B2BPartnerWhereInput[] => [
  { legalName: { contains: q, mode: 'insensitive' } },
  { tradeName: { contains: q, mode: 'insensitive' } },
  { partnerCode: { contains: q, mode: 'insensitive' } },
  { email: { contains: q, mode: 'insensitive' } },
];

/** Read-only wallet console across every agency: balances, money owed, and the combined ledger. */
export class B2BWalletAdminService {
  constructor(private repository: B2BWalletAdminRepository) {}

  async listWallets(dto: WalletListQueryDtoType) {
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    const where: Prisma.B2BPartnerWhereInput = {
      deletedAt: null,
      ...(dto.status ? { status: dto.status } : {}),
      ...(dto.currency ? { currency: dto.currency } : {}),
      ...(dto.balance ? { walletBalance: BALANCE[dto.balance] } : {}),
      ...(dto.q ? { OR: partnerSearch(dto.q) } : {}),
    };
    const { items, total } = await this.repository.listWallets(where, ORDER[dto.sort], pagination.skip, pagination.take);
    const ids = items.map((p) => p.id);
    const [last, dues] = await Promise.all([this.repository.lastEntries(ids), this.repository.groupDues(ids)]);
    const rows = items.map(({ updatedAt: _u, ...p }) => {
      const due = splitDues(dues.filter((d) => d.b2bPartnerId === p.id), p.currency);
      const entry = last.get(p.id);
      return {
        ...p,
        amountDue: due.amount,
        dueBookings: due.count,
        otherDues: due.other,
        lastEntry: entry ? { createdAt: entry.createdAt, entryType: entry.entryType, direction: entry.direction, amount: entry.amount, currency: entry.currency } : null,
      };
    });
    return PaginationDto.create({ items: rows, page: pagination.page, perPage: pagination.perPage, total });
  }

  /** Totals per settlement currency (balances are never summed across currencies). */
  async summary() {
    const since = new Date(Date.now() - FLOW_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const [balances, empty, negative, flows] = await Promise.all([
      this.repository.balancesByCurrency(),
      this.repository.countByCurrency({ walletBalance: { equals: 0 } }),
      this.repository.countByCurrency({ walletBalance: { lt: 0 } }),
      this.repository.flowsSince(since),
    ]);
    const countOf = (rows: { currency: string; _count: { _all: number } }[], currency: string) => rows.find((r) => r.currency === currency)?._count._all ?? 0;
    const flowOf = (currency: string, direction: 'CREDIT' | 'DEBIT') => {
      const r = flows.find((f) => f.currency === currency && f.direction === direction);
      return { amount: r?._sum.amount ?? new Prisma.Decimal(0), count: r?._count._all ?? 0 };
    };
    const currencies = [...new Set([...balances.map((b) => b.currency), ...flows.map((f) => f.currency)])].sort();
    return {
      windowDays: FLOW_WINDOW_DAYS,
      since,
      totalWallets: balances.reduce((n, b) => n + b._count._all, 0),
      byCurrency: currencies.map((currency) => {
        const b = balances.find((x) => x.currency === currency);
        return {
          currency,
          wallets: b?._count._all ?? 0,
          totalBalance: b?._sum.walletBalance ?? new Prisma.Decimal(0),
          emptyWallets: countOf(empty, currency),
          negativeWallets: countOf(negative, currency),
          credits: flowOf(currency, 'CREDIT'),
          debits: flowOf(currency, 'DEBIT'),
        };
      }),
    };
  }

  async listLedger(dto: GlobalLedgerQueryDtoType) {
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    const where: Prisma.B2BLedgerEntryWhereInput = {
      ...(dto.partnerId ? { partnerId: dto.partnerId } : {}),
      ...(dto.entryType ? { entryType: dto.entryType } : {}),
      ...(dto.direction ? { direction: dto.direction } : {}),
      ...(dto.currency ? { currency: dto.currency } : {}),
      ...(dto.from || dto.to ? { createdAt: { ...(dto.from ? { gte: dto.from } : {}), ...(dto.to ? { lte: dto.to } : {}) } } : {}),
      ...(dto.q ? { OR: [{ description: { contains: dto.q, mode: 'insensitive' } }, { partner: { OR: partnerSearch(dto.q) } }] } : {}),
    };
    const { items, total } = await this.repository.listLedger(where, pagination.skip, pagination.take);
    return PaginationDto.create({ items, page: pagination.page, perPage: pagination.perPage, total });
  }
}
