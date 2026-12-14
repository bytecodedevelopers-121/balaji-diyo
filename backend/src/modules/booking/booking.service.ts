import { Prisma } from '@prisma/client';
import { BookingRepository } from './booking.repository';
import { CreateBookingDtoType, GetBookingsDtoType, AddTravellersDtoType, CreateInvoiceDtoType } from './dto';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { sendMail } from '../../lib/mail';
import { mailConfig } from '../../config/mail';
import { bookingAdminAlertEmail, bookingConfirmationEmail, invoiceDocument, invoiceEmail } from './booking.mail';

export class BookingService {
  constructor(private repository: BookingRepository) {}

  // The confirmation + admin alert go out as soon as the booking is saved. They used to wait for
  // PACO's payment webhook, which meant no email at all when that webhook never arrived (localhost,
  // abandoned payment, offline payment). The payment-success email still follows the webhook.
  async create(dto: CreateBookingDtoType, ipAddress?: string) {
    let booking;
    try {
      booking = await this.repository.create({ ...dto, ipAddress: ipAddress ?? null });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        throw new ApiError(400, 'Invalid packageId');
      }
      throw err;
    }

    // Fire-and-forget: a slow or failing send must never fail the booking itself.
    void sendMail({ to: booking.email, ...bookingConfirmationEmail(booking) });
    if (mailConfig.adminEmail) {
      void sendMail({ to: mailConfig.adminEmail, ...bookingAdminAlertEmail(booking) });
    }

    return booking;
  }

  async findAll(dto: GetBookingsDtoType) {
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    const where: Prisma.BookingWhereInput = {
      ...(dto.packageId ? { packageId: dto.packageId } : {}),
      ...(dto.search ? { OR: this.searchConditions(dto.search.trim()) } : {}),
    };

    const [items, total] = await Promise.all([
      this.repository.findMany(where, { skip: pagination.skip, take: pagination.take }),
      this.repository.count(where),
    ]);

    return PaginationDto.create({ items, page: pagination.page, perPage: pagination.perPage, total });
  }

  /** Name/email match, plus the customer-facing booking code: "<package title>-<number>"
   *  (or "#<number>" / "<number>", or the older "BA-…" form) matches on the number, which is what's stored. */
  private searchConditions(search: string): Prisma.BookingWhereInput[] {
    const conditions: Prisma.BookingWhereInput[] = [
      { fullName: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
    ];
    const code = /^(?:#|BA-)?(?:.*-)?(\d{1,9})$/i.exec(search);
    if (code) conditions.push({ bookingNumber: Number(code[1]) });
    return conditions;
  }

  async findById(id: string) {
    const booking = await this.repository.findById(id);
    if (!booking) throw new ApiError(404, 'Booking not found');
    return booking;
  }

  async addTravellers(bookingId: string, dto: AddTravellersDtoType) {
    const booking = await this.findById(bookingId);
    // This route is public (a link in the customer email); B2B traveller lists are only editable through the partner portal.
    if (booking.channel === 'B2B') throw new ApiError(403, 'Travellers on a B2B booking are managed by the agency');
    await this.repository.addTravellers(bookingId, dto.travellers);
    return this.findById(bookingId);
  }

  async createInvoice(bookingId: string, dto: CreateInvoiceDtoType) {
    await this.findById(bookingId);

    const existing = await this.repository.findInvoiceByBookingId(bookingId);
    if (existing) throw new ApiError(409, 'This booking already has an invoice');

    const invoice = await this.repository.createInvoice(bookingId, dto);

    // Email the new invoice to the customer right away — fire-and-forget, like the booking emails:
    // a failed send must not fail the invoice. The admin can resend it (sendInvoice).
    const withInvoice = await this.findById(bookingId);
    void sendMail({ to: withInvoice.email, ...invoiceEmail(withInvoice) });

    return invoice;
  }

  /** Printable A4 invoice page (HTML) for the admin's "Print invoice". */
  async getInvoiceDocument(bookingId: string) {
    const booking = await this.findById(bookingId);
    if (!booking.invoice) throw new ApiError(404, 'This booking has no invoice yet');
    return { html: invoiceDocument(booking) };
  }

  /** (Re)sends the invoice email to the customer and reports whether it actually went out. */
  async sendInvoice(bookingId: string) {
    const booking = await this.findById(bookingId);
    if (!booking.invoice) throw new ApiError(404, 'This booking has no invoice yet');
    const sent = await sendMail({ to: booking.email, ...invoiceEmail(booking) });
    if (!sent) throw new ApiError(502, 'The invoice email could not be sent. Check the SMTP settings and try again.');
    return { sentTo: booking.email };
  }

  private async assertNoB2B(ids: string[]) {
    if ((await this.repository.countB2B(ids)) > 0) {
      throw new ApiError(409, 'B2B bookings cannot be deleted; cancel them from the B2B bookings console instead');
    }
  }

  async remove(id: string) {
    await this.findById(id);
    await this.assertNoB2B([id]);
    await this.repository.delete(id);
  }

  async bulkRemove(ids: string[]) {
    await this.assertNoB2B(ids);
    await this.repository.bulkDelete(ids);
  }
}
