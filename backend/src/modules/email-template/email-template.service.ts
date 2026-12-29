import type { EmailTemplate, Prisma } from '@prisma/client';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { adminPanelOrigin } from '../../config/admin-panel';
import { fallbackAdminRecipients, isMailConfigured } from '../../config/mail';
import { EMAIL_LOGO_CID, emailLogoDataUri } from '../../lib/email-template';
import { deliverMail } from '../../lib/mail';
import type { EmailContentDtoType, ListDeliveriesQueryDtoType, UpdateEmailTemplateDtoType } from './dto';
import { EMAIL_TEMPLATES, findDefinition, sampleVariables, type EmailTemplateDefinition } from './email-template.definitions';
import { EmailOutboxRepository } from './email-outbox.repository';
import { EmailTemplateRepository, type EmailTemplateData } from './email-template.repository';
import { placeholderProblem, renderTemplate, sanitizeBody } from './email-template.render';

export class EmailTemplateService {
  constructor(
    private repository: EmailTemplateRepository,
    private outbox: EmailOutboxRepository,
  ) {}

  async findAll() {
    const saved = await this.repository.findMany();
    return EMAIL_TEMPLATES.map((d) => this.view(d, saved.find((s) => s.key === d.key) ?? null));
  }

  async findByKey(key: string) {
    const definition = this.definition(key);
    const saved = await this.repository.findByKey(key);
    const editor = saved?.updatedById ? await this.repository.findUserName(saved.updatedById) : null;
    return {
      ...this.view(definition, saved),
      variables: definition.variables,
      updatedBy: editor ? [editor.firstName, editor.lastName].filter(Boolean).join(' ') || editor.email : null,
    };
  }

  async update(key: string, dto: UpdateEmailTemplateDtoType, userId: string) {
    const definition = this.definition(key);
    const { version, recipients, isActive } = dto;
    return this.save(definition, version, { ...this.checked(definition, dto), recipients, isActive }, userId, 'updated');
  }

  /** Back to the built-in wording; recipients and the on/off switch stay as they are. */
  async reset(key: string, version: number, userId: string) {
    const definition = this.definition(key);
    const saved = await this.repository.findByKey(key);
    if (!saved) return this.findByKey(key);
    return this.save(definition, version, { ...definition.defaults, recipients: saved.recipients, isActive: saved.isActive }, userId, 'reset');
  }

  preview(key: string, dto: EmailContentDtoType) {
    const definition = this.definition(key);
    const mail = renderTemplate(definition, this.checked(definition, dto), sampleVariables(definition));
    // cid: images only resolve inside a mail client.
    return { subject: mail.subject, html: mail.html.replaceAll(`cid:${EMAIL_LOGO_CID}`, emailLogoDataUri()) };
  }

  /** Sends the wording as typed (saved or not) with sample values, only ever to the signed-in user. */
  async sendTest(key: string, dto: EmailContentDtoType, to: string): Promise<void> {
    const definition = this.definition(key);
    if (!isMailConfigured) throw new ApiError(503, 'Email sending is not set up on the server (SMTP settings are missing)');
    const mail = renderTemplate(definition, this.checked(definition, dto), sampleVariables(definition));
    try {
      await deliverMail({ to, subject: `[Test] ${mail.subject}`, html: mail.html });
    } catch (err) {
      console.error('Test email failed', { key, err });
      throw new ApiError(502, 'The test email could not be sent. Check the SMTP settings and try again.');
    }
  }

  async findDeliveries(dto: ListDeliveriesQueryDtoType) {
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    const where: Prisma.EmailOutboxWhereInput = {
      ...(dto.templateKey ? { templateKey: dto.templateKey } : {}),
      ...(dto.status ? { status: dto.status } : {}),
    };
    const [items, total] = await Promise.all([this.outbox.findMany(where, { skip: pagination.skip, take: pagination.take }), this.outbox.count(where)]);
    return PaginationDto.create({ items, page: pagination.page, perPage: pagination.perPage, total });
  }

  async retryDelivery(id: string): Promise<void> {
    if (!(await this.outbox.requeue(id))) throw new ApiError(409, 'Only a failed email can be retried');
  }

  private definition(key: string): EmailTemplateDefinition {
    const definition = findDefinition(key);
    if (!definition) throw new ApiError(404, 'Email template not found');
    return definition;
  }

  /** The content as it may be stored: sanitized, with every placeholder valid. */
  private checked(definition: EmailTemplateDefinition, dto: EmailContentDtoType): EmailContentDtoType {
    const content = { subject: dto.subject, heading: dto.heading, bodyHtml: sanitizeBody(dto.bodyHtml), buttonLabel: dto.buttonLabel };
    const names = { subject: 'Subject', heading: 'Heading', bodyHtml: 'Message', buttonLabel: 'Button label' } as const;
    for (const field of Object.keys(names) as (keyof typeof names)[]) {
      const problem = placeholderProblem(content[field], definition);
      if (problem) throw ApiError.badRequest(`${names[field]}: ${problem}`);
    }
    if (!content.bodyHtml.replace(/<[^>]*>|&nbsp;|\s/g, '')) throw ApiError.badRequest('Message: write some text');
    return content;
  }

  private async save(definition: EmailTemplateDefinition, version: number, data: EmailTemplateData, userId: string, verb: 'updated' | 'reset') {
    const { key, name } = definition;
    const before = await this.repository.findByKey(key);
    const old: EmailTemplateData = before ?? { ...definition.defaults, recipients: [], isActive: true };
    const fields = Object.keys(data) as (keyof EmailTemplateData)[];
    const changed = fields.filter((f) => JSON.stringify(old[f]) !== JSON.stringify(data[f]));
    const saved = await this.repository.save(key, version, data, userId, {
      loggerType: 'admin',
      loggerId: userId,
      primaryAction: `email_template.${verb}`,
      actionKey: `email_template.${verb}`,
      actionTitle: `Email template "${name}" ${verb}`,
      actionCategory: 'email_template',
      actionCategoryKey: 'email_template',
      actionCategoryId: key,
      // The replaced values are kept, so an unwanted edit can be looked up and undone.
      actionData: { changed, previous: Object.fromEntries(changed.map((f) => [f, old[f]])) },
    });
    if (!saved) throw new ApiError(409, 'Someone else changed this template while you were editing. Reload the page to see their version');
    return this.findByKey(key);
  }

  private view(d: EmailTemplateDefinition, saved: EmailTemplate | null) {
    const { subject, heading, bodyHtml, buttonLabel } = saved ?? d.defaults;
    return {
      key: d.key,
      name: d.name,
      description: d.description,
      subject,
      heading,
      bodyHtml,
      buttonLabel,
      recipients: saved?.recipients ?? [],
      isActive: saved?.isActive ?? true,
      version: saved?.version ?? 0,
      updatedAt: saved?.updatedAt ?? null,
      // What the panel warns about.
      setup: { smtpConfigured: isMailConfigured, adminUrlConfigured: adminPanelOrigin() !== '', fallbackRecipients: fallbackAdminRecipients },
    };
  }
}
