-- SLA tickets are removed: on-request bookings and amendments are found by their booking status
-- (PENDING_APPROVAL / AMENDMENT_REQUESTED) instead of through a separate ticket with a response clock.

-- DropTable (its indexes, CHECK and foreign key go with it)
DROP TABLE "b2b_sla_tickets";

-- DropEnum
DROP TYPE "SlaTicketStatus";

-- The SLA permissions no longer guard anything (role links are removed by ON DELETE CASCADE).
DELETE FROM "permissions" WHERE subject = 'b2b_sla';
