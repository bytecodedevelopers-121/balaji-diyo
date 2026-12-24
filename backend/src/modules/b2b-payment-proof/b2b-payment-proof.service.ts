import { Prisma } from '@prisma/client';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { sendMail } from '../../lib/mail';
import { buildAuditEntry } from '../b2b-common/b2b-audit';
import { KycStorage } from '../b2b-common/b2b-kyc-storage';
import { Dec } from '../b2b-common/b2b-money';
import { DUE_STATUSES, B2BFinanceRepository, FinanceTx } from '../b2b-finance/b2b-finance.repository';
import { B2BLedgerService, assertSettlesIn } from '../b2b-ledger/b2b-ledger.service';
import { B2BPaymentProofRepository } from './b2b-payment-proof.repository';
import type { ApproveProofDtoType, ProofListQueryDtoType, RejectProofDtoType, SubmitProofDtoType } from './dto';

/** Receipts waiting for review per agency — stops a stuck/abusive account flooding the finance queue. */
const MAX_PENDING_PER_PARTNER = 10;

type ProofRow = NonNullable<Awaited<ReturnType<B2BPaymentProofRepository['findById']>>>;

/** Response shape: the storage key never leaves the server. */
const toView = ({ fileUrl: _fileUrl, ...p }: ProofRow) => ({ ...p, hasReceipt: true, bookingRef: p.booking ? `BA-${p.booking.bookingNumber}` : null });

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export class B2BPaymentProofService {
  constructor(
    private repository: B2BPaymentProofRepository,
    private finance: B2BFinanceRepository,
    private ledger: B2BLedgerService,
    private storage: KycStorage,
    // Applies an approved receipt to a booking (no wallet movement); implemented by the booking service.
    private bookings: { recordVerifiedTransfer(tx: FinanceTx, a: { bookingId: string; partnerId: string; proofId: string; amount: Dec; adminId: string }): Promise<{ reference: string }> },
  ) {}

  /** Shown to agents on the "pay by transfer" form. Configured per deployment; empty until the office sets it. */
  async instructions(partnerId: string) {
    const partner = await this.finance.findPartnerContact(partnerId);
    if (!partner) throw new ApiError(404, 'Partner not found');
    // Transfers are made in the agency's settlement currency.
    return { instructions: process.env.B2B_PAYMENT_INSTRUCTIONS?.trim() || null, currency: partner.currency };
  }

  // ── Partner ──────────────────────────────────────────────────────────────

  async submit(partnerId: string, actor: { userId: string }, dto: SubmitProofDtoType, file: Express.Multer.File | undefined, owner?: string) {
    if (!file) throw new ApiError(400, 'Attach the payment receipt (PDF, JPG, PNG or WebP)');
    const partner = await this.finance.findPartnerContact(partnerId);
    if (!partner) throw new ApiError(404, 'Partner not found');
    if (partner.status !== 'ACTIVE') throw new ApiError(403, 'Partner account is not active');

    if (dto.bookingId) {
      const b = await this.repository.findBookingForProof(partnerId, dto.bookingId, owner);
      if (!b) throw new ApiError(404, 'Booking not found');
      if (!(DUE_STATUSES as readonly string[]).includes(b.b2bStatus ?? '')) throw new ApiError(409, 'This booking does not accept payments');
      assertSettlesIn(partner, b.currency, 'This booking');
      const outstanding = new Dec((b.netPayable ?? 0).toString()).minus(new Dec(b.amountPaid.toString()));
      if (dto.amount.gt(outstanding)) throw new ApiError(409, `Only ${outstanding.toFixed(2)} ${b.currency ?? partner.currency} is still due on this booking`);
      // Installments: receipts still awaiting verification already cover part of the balance, so a new one may only
      // cover what is left after them — otherwise two pending receipts could together overpay the booking.
      const pending = new Dec(await this.repository.sumPendingForBooking(b.id));
      const payable = outstanding.minus(pending);
      if (pending.gt(0) && dto.amount.gt(payable)) {
        throw new ApiError(409, payable.lte(0)
          ? `Payments of ${pending.toFixed(2)} ${b.currency ?? partner.currency} already awaiting verification cover the full balance of this booking`
          : `${pending.toFixed(2)} ${b.currency ?? partner.currency} is already awaiting verification on this booking; you can submit at most ${payable.toFixed(2)} more`);
      }
    }
    if ((await this.repository.countPending(partnerId)) >= MAX_PENDING_PER_PARTNER) {
      throw new ApiError(429, `You already have ${MAX_PENDING_PER_PARTNER} payments awaiting verification. Please wait for them to be reviewed.`);
    }
    if (await this.repository.findLiveDuplicate(dto.method, dto.referenceNo)) {
      throw new ApiError(409, 'This transaction reference has already been submitted');
    }

    const stored = await this.storage.save(partnerId, file);
    try {
      const proof = await this.repository.create({
        partnerId, bookingId: dto.bookingId ?? null, submittedById: actor.userId, method: dto.method, referenceNo: dto.referenceNo,
        amount: dto.amount.toString(), currency: partner.currency, transferredAt: dto.transferredAt ?? null, note: dto.note ?? null,
        fileUrl: stored.fileUrl, fileName: stored.fileName,
      });
      await this.finance.writeAudit(buildAuditEntry({
        actorType: 'user', actorId: actor.userId, action: 'payment_proof.submitted', title: 'Payment proof submitted',
        category: 'b2b_payment', categoryId: partnerId, data: { proofId: proof.id, method: dto.method, referenceNo: dto.referenceNo, amount: dto.amount.toString(), bookingId: dto.bookingId ?? null },
      }));
      const { fileUrl: _key, ...view } = proof;
      return { ...view, hasReceipt: true, bookingRef: null };
    } catch (e) {
      await this.storage.removeQuietly([stored.fileUrl]);
      // Lost a race with the unique index: same message as the pre-check.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ApiError(409, 'This transaction reference has already been submitted');
      throw e;
    }
  }

  async listMine(partnerId: string, query: ProofListQueryDtoType) {
    return this.list({ ...query, partnerId });
  }

  async getMyFile(partnerId: string, id: string) {
    const proof = await this.repository.findById(id);
    // Another agency's proof is indistinguishable from a missing one.
    if (!proof || proof.partnerId !== partnerId) throw new ApiError(404, 'Payment proof not found');
    return { absolutePath: this.storage.resolve(proof.fileUrl), fileName: proof.fileName };
  }

  // ── Staff ────────────────────────────────────────────────────────────────

  async list(query: ProofListQueryDtoType) {
    const pagination = new PaginationQueryDto({ page: query.page, perPage: query.perPage });
    const q = query.q?.trim();
    const where: Prisma.B2BPaymentProofWhereInput = {
      ...(query.partnerId ? { partnerId: query.partnerId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(q ? { OR: [{ referenceNo: { contains: q, mode: 'insensitive' } }, { partner: { legalName: { contains: q, mode: 'insensitive' } } }, { partner: { partnerCode: { contains: q, mode: 'insensitive' } } }] } : {}),
    };
    const { items, total } = await this.repository.list(where, pagination.skip, pagination.take);
    return PaginationDto.create({ items: items.map(toView), page: pagination.page, perPage: pagination.perPage, total });
  }

  async get(id: string) {
    const proof = await this.repository.findById(id);
    if (!proof) throw new ApiError(404, 'Payment proof not found');
    return toView(proof);
  }

  async getFile(id: string) {
    const proof = await this.repository.findById(id);
    if (!proof) throw new ApiError(404, 'Payment proof not found');
    return { absolutePath: this.storage.resolve(proof.fileUrl), fileName: proof.fileName };
  }

  /**
   * Confirms the money arrived and credits the wallet — exactly once. The proof row is locked first, then the
   * partner row; the ledger posting is keyed on the proof id, so even a double submit cannot credit twice.
   */
  async approve(adminId: string, id: string, dto: ApproveProofDtoType) {
    const decided = await this.finance.withTransaction(async (tx) => {
      const proof = await tx.lockProof(id);
      if (!proof) throw new ApiError(404, 'Payment proof not found');
      if (proof.status !== 'PENDING') throw new ApiError(409, `This payment was already ${proof.status.toLowerCase()}`);

      const partner = await tx.lockPartner(proof.partnerId);
      if (!partner) throw new ApiError(404, 'Partner not found');
      assertSettlesIn(partner, proof.currency, 'This payment');

      const received = dto.receivedAmount ?? proof.amount;
      if (received.gt(proof.amount)) throw new ApiError(400, 'Received amount cannot exceed the amount the agent submitted. Use a ledger adjustment for anything extra.');

      let ledgerEntryId: string | null = null;
      let bookingRef: string | null = null;
      if (proof.bookingId) {
        // Pays the booking directly — the money never touches the wallet.
        bookingRef = (await this.bookings.recordVerifiedTransfer(tx, { bookingId: proof.bookingId, partnerId: partner.id, proofId: id, amount: received, adminId })).reference;
      } else {
        const posted = await this.ledger.post(tx, partner, {
          direction: 'CREDIT', entryType: 'WALLET_TOPUP', amount: received,
          referenceType: 'PAYMENT_PROOF', referenceId: proof.id, createdById: adminId,
          description: `Manual payment (${proof.method.replace(/_/g, ' ').toLowerCase()}) ref ${proof.referenceNo}`,
        });
        if (!posted.entryId) throw ApiError.internal('Payment proof was already credited');
        ledgerEntryId = posted.entryId;
        // A top-up first pays off what the agency still owes on its bookings.
        await this.ledger.settleDues(tx, posted.partner, adminId);
      }

      await tx.decideProof(id, {
        status: 'APPROVED', receivedAmount: received.toString(), reviewedById: adminId, reviewedAt: new Date(),
        reviewNote: dto.note || null, ledgerEntryId,
      });
      await tx.audit(buildAuditEntry({
        actorType: 'admin', actorId: adminId, action: 'payment_proof.approved', title: 'Payment proof approved',
        category: 'b2b_payment', categoryId: partner.id,
        data: { proofId: id, claimed: proof.amount.toString(), received: received.toString(), ledgerEntryId, bookingId: proof.bookingId },
      }));
      return { partnerId: partner.id, received: received.toString(), claimed: proof.amount.toString(), referenceNo: proof.referenceNo, bookingRef };
    });
    await this.notifySubmitter(id, `Your payment ${decided.referenceNo} was verified`,
      `<p>We confirmed <strong>${decided.received} USD</strong> for transaction ${escapeHtml(decided.referenceNo)} and ${decided.bookingRef ? `applied it to booking <strong>${decided.bookingRef}</strong>` : 'added it to your wallet'}.</p>`
      + (decided.received !== decided.claimed ? `<p>You submitted ${decided.claimed} USD; ${decided.received} USD was received.</p>` : ''));
    return this.get(id);
  }

  async reject(adminId: string, id: string, dto: RejectProofDtoType) {
    const referenceNo = await this.finance.withTransaction(async (tx) => {
      const proof = await tx.lockProof(id);
      if (!proof) throw new ApiError(404, 'Payment proof not found');
      if (proof.status !== 'PENDING') throw new ApiError(409, `This payment was already ${proof.status.toLowerCase()}`);
      await tx.decideProof(id, { status: 'REJECTED', reviewedById: adminId, reviewedAt: new Date(), reviewNote: dto.reason });
      await tx.audit(buildAuditEntry({
        actorType: 'admin', actorId: adminId, action: 'payment_proof.rejected', title: 'Payment proof rejected',
        category: 'b2b_payment', categoryId: proof.partnerId, data: { proofId: id, reason: dto.reason },
      }));
      return proof.referenceNo;
    });
    await this.notifySubmitter(id, `Your payment ${referenceNo} was not accepted`,
      `<p>We could not verify transaction ${escapeHtml(referenceNo)}.</p><p>Reason: ${escapeHtml(dto.reason)}</p><p>Please check the details and submit it again.</p>`);
    return this.get(id);
  }

  /** Best effort, after commit: an email problem must never undo a verified payment. */
  private async notifySubmitter(proofId: string, subject: string, html: string): Promise<void> {
    try {
      const proof = await this.repository.findById(proofId);
      const to = proof ? await this.repository.findSubmitterEmail(proof.submittedById) : null;
      if (to) void sendMail({ to, subject, html });
    } catch {
      // ignored on purpose
    }
  }
}
