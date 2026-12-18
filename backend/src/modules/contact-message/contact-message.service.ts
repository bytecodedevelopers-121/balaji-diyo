import { ContactMessage, Prisma } from '@prisma/client';
import { ContactMessageRepository } from './contact-message.repository';
import { CreateContactMessageDtoType, GetContactMessagesDtoType } from './dto';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { sendMail } from '../../lib/mail';
import { lookupIpGeolocation } from '../../lib/ip-geolocation';
import { mailConfig } from '../../config/mail';
import { enquiryAdminAlertEmail } from './contact-message.mail';

export class ContactMessageService {
  constructor(private repository: ContactMessageRepository) {}

  // Fire-and-forget, same shape as booking.service.ts's own notification
  // email (and revalidateFrontendTags before it): a failed/unconfigured
  // send must never fail the write itself. The geolocation lookup is
  // awaited (not fire-and-forget) since the resolved country/countryCode
  // need to be on `message` before it's saved and mailed — it degrades to
  // both fields being null rather than throwing, so this never blocks a
  // submission either.
  async create(dto: CreateContactMessageDtoType, ipAddress?: string) {
    const geo = await lookupIpGeolocation(ipAddress);
    const message = await this.repository.create({
      ...dto,
      ipAddress: ipAddress ?? null,
      country: geo?.country ?? null,
      countryCode: geo?.countryCode ?? null,
    });

    const [enriched] = await this.withPackageTitles([message]);

    if (mailConfig.enquiryAdminEmails) {
      void sendMail({ to: mailConfig.enquiryAdminEmails, ...enquiryAdminAlertEmail(enriched) });
    }

    return enriched;
  }

  /** Adds `packageTitle` so the admin can see which package an enquiry is about without a second lookup. */
  private async withPackageTitles(messages: ContactMessage[]) {
    const ids = [...new Set(messages.map((m) => m.packageId).filter((id): id is string => !!id))];
    const titles = await this.repository.findPackageTitles(ids);
    return messages.map((m) => ({ ...m, packageTitle: (m.packageId && titles.get(m.packageId)) || null }));
  }

  async findAll(dto: GetContactMessagesDtoType) {
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    const where: Prisma.ContactMessageWhereInput = {
      ...(dto.isRead !== undefined ? { isRead: dto.isRead } : {}),
      ...(dto.hasCost ? (dto.hasCost === 'true' ? { message: { contains: 'Total price:' } } : { NOT: { message: { contains: 'Total price:' } } }) : {}),
      ...(dto.types ? { type: { in: dto.types.split(',').map((t) => t.trim()).filter(Boolean) } } : {}),
      ...(dto.search
        ? { OR: [{ name: { contains: dto.search, mode: 'insensitive' } }, { email: { contains: dto.search, mode: 'insensitive' } }] }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.repository.findMany(where, { skip: pagination.skip, take: pagination.take }),
      this.repository.count(where),
    ]);

    return PaginationDto.create({ items: await this.withPackageTitles(items), page: pagination.page, perPage: pagination.perPage, total });
  }

  private async assertExists(id: string) {
    const message = await this.repository.findById(id);
    if (!message) throw new ApiError(404, 'Contact message not found');
    return message;
  }

  async findById(id: string) {
    const [message] = await this.withPackageTitles([await this.assertExists(id)]);
    return message;
  }

  async setRead(id: string, isRead: boolean) {
    await this.assertExists(id);
    return this.repository.setRead(id, isRead);
  }

  async remove(id: string) {
    await this.assertExists(id);
    await this.repository.delete(id);
  }

  async bulkRemove(ids: string[]) {
    await this.repository.bulkDelete(ids);
  }
}
