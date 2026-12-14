import { Prisma } from '@prisma/client';

export type B2BAuditAction =
  | 'auth.login'
  | 'auth.login_failed'
  | 'partner.registered'
  | 'partner.created_by_staff'
  | 'partner.password_reset_issued'
  | 'partner.kyc_uploaded'
  | 'partner.kyc_resubmitted'
  | 'partner.kyc_uploaded_by_staff'
  | 'partner.kyc_document_updated'
  | 'partner.kyc_document_verified'
  | 'partner.kyc_document_rejected'
  | 'partner.status_changed'
  | 'partner.contacts_saved'
  | 'partner.credit_updated'
  | 'team.member_invited'
  | 'team.member_updated'
  | 'team.role_created'
  | 'team.role_updated'
  | 'contract.created'
  | 'contract.updated'
  | 'partner_package_price.saved'
  | 'allotment.upserted'
  | 'departure.capacity_updated'
  | 'hold.created'
  | 'hold.released'
  | 'hold.expired'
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
  | 'wallet.topup_initiated'
  | 'wallet.topup_credited'
  | 'payment_proof.submitted'
  | 'payment_proof.approved'
  | 'payment_proof.rejected'
  | 'ledger.adjustment'
  | 'ledger.credit_limit_updated'
  | 'credit.alert_raised'
  | 'credit.alert_reset'
  | 'sla.created'
  | 'sla.resolved'
  | 'sla.escalated'
  | 'sla.breached'
  | 'sla.updated'
  | 'settlement.recorded'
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
  categoryId: string; // partner id the entry is about
  category: 'b2b_partner' | 'b2b_contract' | 'b2b_allotment' | 'b2b_departure' | 'b2b_booking' | 'b2b_ledger' | 'b2b_payment' | 'b2b_sla' | 'b2b_integration' | 'b2b_client';
  data?: Prisma.InputJsonValue;
}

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
  partnerId: a.categoryId,
  ...(a.data !== undefined ? { actionData: a.data } : {}),
});
