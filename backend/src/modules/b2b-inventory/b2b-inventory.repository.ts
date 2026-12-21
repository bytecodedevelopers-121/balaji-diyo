import { Prisma, PrismaClient } from '@prisma/client';
import type { AllotmentSeats } from './availability';

export interface LockedDeparture {
  id: string;
  packageId: string;
  departureDate: Date;
  departureStatus: string;
  totalSeats: number | null;
  bookedSeats: number;
  cutoffHours: number;
}

export const allotmentInclude = {
  partner: { select: { id: true, partnerCode: true, legalName: true } },
  departure: { select: { id: true, departureDate: true, totalSeats: true, bookedSeats: true, package: { select: { id: true, title: true } } } },
} as const satisfies Prisma.B2BInventoryAllotmentInclude;

/**
 * Query surface available inside an inventory transaction. Business rules stay
 * in the service; this class only runs statements on the transaction's client.
 *
 * LOCK ORDER (every writer, no exceptions): departure row → its allotment rows
 * (ordered by id). A single global order means concurrent writers
 * serialize instead of deadlocking.
 */
export class InventoryTx {
  constructor(protected tx: Prisma.TransactionClient) {}

  async lockDeparture(id: string): Promise<LockedDeparture | null> {
    const rows = await this.tx.$queryRaw<LockedDeparture[]>`
      SELECT id, "packageId", "departureDate", "departureStatus", "totalSeats", "bookedSeats", "cutoffHours"
      FROM package_departures WHERE id = ${id} FOR UPDATE`;
    return rows[0] ?? null;
  }

  lockAllotments(departureId: string): Promise<AllotmentSeats[]> {
    return this.tx.$queryRaw<AllotmentSeats[]>`
      SELECT id, "partnerId", "allocatedSeats", "bookedSeats", "releaseBeforeHours", "isActive"
      FROM b2b_inventory_allotments WHERE "departureId" = ${departureId} ORDER BY id FOR UPDATE`;
  }

  /** Moves the booked counter by a signed delta on the departure and (if any) its allotment; clamped at 0. */
  async adjustBookedSeats(departureId: string, allotmentId: string | null, delta: number): Promise<void> {
    await this.tx.$executeRaw`
      UPDATE package_departures SET "bookedSeats" = GREATEST("bookedSeats" + ${delta}::int, 0), "updatedAt" = now() WHERE id = ${departureId}`;
    if (allotmentId) {
      await this.tx.$executeRaw`
        UPDATE b2b_inventory_allotments SET "bookedSeats" = GREATEST("bookedSeats" + ${delta}::int, 0), "updatedAt" = now() WHERE id = ${allotmentId}`;
    }
  }

  findPartnerStatus(partnerId: string) {
    return this.tx.b2BPartner.findFirst({ where: { id: partnerId, deletedAt: null }, select: { status: true } });
  }

  upsertAllotment(partnerId: string, departureId: string, data: { allocatedSeats: number; releaseBeforeHours: number; isActive: boolean }) {
    return this.tx.b2BInventoryAllotment.upsert({
      where: { partnerId_departureId: { partnerId, departureId } },
      create: { partnerId, departureId, ...data },
      update: data,
      include: allotmentInclude,
    });
  }

  setDepartureCapacity(departureId: string, data: { totalSeats: number | null; cutoffHours: number }) {
    return this.tx.departure.update({
      where: { id: departureId }, data,
      select: { id: true, packageId: true, departureDate: true, totalSeats: true, bookedSeats: true, cutoffHours: true },
    });
  }

  audit(entry: Prisma.ActivityLogUncheckedCreateInput) {
    return this.tx.activityLog.create({ data: entry, select: { id: true } });
  }
}

export class B2BInventoryRepository {
  constructor(private prisma: PrismaClient) {}

  withTransaction<T>(fn: (tx: InventoryTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((client) => fn(new InventoryTx(client)));
  }

  /** Non-locking snapshot for read paths (quotes, catalog, availability display). */
  findDepartureSnapshot(departureId: string) {
    return this.prisma.departure.findUnique({
      where: { id: departureId },
      select: {
        id: true, departureDate: true, totalSeats: true, bookedSeats: true,
        allotments: { select: { id: true, partnerId: true, allocatedSeats: true, bookedSeats: true, releaseBeforeHours: true, isActive: true } },
      },
    });
  }

  findAllotmentById(id: string) {
    return this.prisma.b2BInventoryAllotment.findUnique({ where: { id }, include: allotmentInclude });
  }

  async listAllotments(where: Prisma.B2BInventoryAllotmentWhereInput, skip: number, take: number) {
    const [items, total] = await Promise.all([
      this.prisma.b2BInventoryAllotment.findMany({ where, include: allotmentInclude, orderBy: [{ departure: { departureDate: 'asc' } }, { createdAt: 'desc' }], skip, take }),
      this.prisma.b2BInventoryAllotment.count({ where }),
    ]);
    return { items, total };
  }
}
