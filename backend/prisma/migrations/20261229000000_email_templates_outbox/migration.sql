-- Staff-editable system emails, and the outbox they are sent from.
CREATE TYPE "EmailOutboxStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

CREATE TABLE "email_templates" (
    "key" VARCHAR(80) NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "heading" VARCHAR(200) NOT NULL,
    "bodyHtml" TEXT NOT NULL,
    "buttonLabel" VARCHAR(60) NOT NULL,
    "recipients" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_templates_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "email_outbox" (
    "id" TEXT NOT NULL,
    "templateKey" VARCHAR(80) NOT NULL,
    "recipient" VARCHAR(254) NOT NULL,
    "variables" JSONB NOT NULL,
    "relatedId" TEXT,
    "status" "EmailOutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "subject" TEXT,
    "lastError" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_outbox_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "email_outbox_status_nextAttemptAt_idx" ON "email_outbox"("status", "nextAttemptAt");
CREATE INDEX "email_outbox_templateKey_createdAt_idx" ON "email_outbox"("templateKey", "createdAt");
CREATE INDEX "email_outbox_relatedId_idx" ON "email_outbox"("relatedId");

-- Make the new permission subject available to role management without requiring a separate seed command.
INSERT INTO "permissions" ("id", "action", "subject", "name") VALUES
    ('permission-email-template-read', 'read', 'email_template', 'read:email_template'),
    ('permission-email-template-update', 'update', 'email_template', 'update:email_template')
ON CONFLICT ("action", "subject") DO NOTHING;

INSERT INTO "_RolePermissions" ("A", "B")
SELECT p."id", r."id" FROM "permissions" p CROSS JOIN "roles" r
WHERE p."subject" = 'email_template' AND r."name" = 'Super Admin'
ON CONFLICT DO NOTHING;
