import { currentClientIp } from '../../common/utils/request-context';
import { Prisma } from '@prisma/client';

export type B2BAuditAction =
  | 'auth.login'
  | 'auth.login_failed'
  | 'partner.registered'
  | 'partner.created_by_staff'
  | 'partner.password_reset_issued'
  | 'partner.kyc_uploaded_by_staff'
  | 'partner.kyc_uploaded_by_agency'
  | 'partner.kyc_document_updated'
  | 'partner.kyc_document_verified'
  | 'partner.kyc_document_rejected'
  | 'partner.status_changed'
  | 'partner.contacts_saved'
  | 'partner.details_updated'
  | 'partner.user_updated'
  | 'partner.currency_updated'
  | 'team.member_invited'
  | 'team.member_updated'
  | 'team.role_created'
  | 'team.role_updated'
  | 'partner_package_price.saved'
  | 'allotment.upserted'
  | 'departure.capacity_updated'
  | 'booking.instant_confirmed'
  | 'booking.on_request_submitted'
  | 'booking.approved'
  | 'booking.rejected'
  | 'booking.changes_requested'
  | 'booking.resubmitted'
  | 'booking.cancelled'
  | 'traveller.updated'
  | 'booking.updated'
  | 'client.archived'
  | 'client.restored'
  | 'client.deleted'
  | 'traveller.document_uploaded'
  | 'traveller.document_deleted'
  | 'booking.pending_payment'
  | 'booking.payment_recorded'
  | 'booking.expired_unpaid'
  | 'booking.payment_reminder'
  | 'booking.completed'
  | 'booking.amendment_requested'
  | 'booking.amendment_resolved'
  | 'payment_proof.submitted'
  | 'payment_proof.approved'
  | 'payment_proof.rejected'
  | 'apikey.created'
  | 'apikey.rotated'
  | 'apikey.revoked'
  | 'webhook.created'
  | 'webhook.updated'
  | 'webhook.deleted'
  | 'webhook.secret_rotated';

interface AuditInput {
  // 'admin' = internal staff (ActivityLogService resolves these to actor names), 'user' = partner user.
  actorType: 'admin' | 'user' | 'system';
  actorId: string;
  action: B2BAuditAction;
  title: string;
  categoryId: string; // id of the record the entry is about, of the kind `category` names
  category: 'b2b_partner' | 'b2b_contract' | 'b2b_allotment' | 'b2b_departure' | 'b2b_booking' | 'b2b_payment' | 'b2b_integration' | 'b2b_client';
  data?: Prisma.InputJsonValue;
}

const ABOUT_THE_AGENCY: AuditInput['category'][] = ['b2b_partner', 'b2b_payment', 'b2b_integration'];

/** The agency an entry belongs to: named in its data, or the category id when the entry is about the agency itself. */
const agencyOf = (a: AuditInput): string | null => {
  const named = a.data && typeof a.data === 'object' && 'partnerId' in a.data ? a.data.partnerId : null;
  if (typeof named === 'string') return named;
  return ABOUT_THE_AGENCY.includes(a.category) ? a.categoryId : null;
};

/** Builds an ActivityLog row; repositories write it inside the same transaction as the change it records. */
export const buildAuditEntry = (a: AuditInput): Prisma.ActivityLogUncheckedCreateInput => ({
  loggerType: a.actorType,
  loggerId: a.actorId,
  primaryAction: a.action,
  actionTitle: a.title,
  actionKey: a.action,
  actionCategory: a.category,
  actionCategoryKey: a.category,
  actionCategoryId: a.categoryId,
  partnerId: agencyOf(a),
  ipAddress: currentClientIp(),
  ...(a.data !== undefined ? { actionData: a.data } : {}),
});
