-- Outbox and delivery log for WhatsApp staff alerts.
CREATE TYPE "WhatsAppMessageStatus" AS ENUM ('PENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED');

CREATE TABLE "whatsapp_messages" (
    "id" TEXT NOT NULL,
    "template" VARCHAR(512) NOT NULL,
    "language" VARCHAR(20) NOT NULL,
    "recipient" VARCHAR(20) NOT NULL,
    "bodyParams" TEXT[],
    "buttonParam" TEXT NOT NULL,
    "relatedId" TEXT,
    "status" "WhatsAppMessageStatus" NOT NULL DEFAULT 'PENDING',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "providerMessageId" TEXT,
    "lastError" TEXT,
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "whatsapp_messages_providerMessageId_key" ON "whatsapp_messages"("providerMessageId");
CREATE INDEX "whatsapp_messages_status_nextAttemptAt_idx" ON "whatsapp_messages"("status", "nextAttemptAt");
CREATE INDEX "whatsapp_messages_relatedId_idx" ON "whatsapp_messages"("relatedId");
