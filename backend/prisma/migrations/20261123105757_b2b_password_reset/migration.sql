-- CreateTable
CREATE TABLE "b2b_password_reset_tokens" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "b2b_password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "b2b_password_reset_tokens_tokenHash_key" ON "b2b_password_reset_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "b2b_password_reset_tokens_userId_createdAt_idx" ON "b2b_password_reset_tokens"("userId", "createdAt");
