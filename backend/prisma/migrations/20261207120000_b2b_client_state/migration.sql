-- CreateTable
CREATE TABLE "b2b_client_states" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "clientKey" VARCHAR(300) NOT NULL,
    "status" VARCHAR(12) NOT NULL,
    "changedById" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "b2b_client_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "b2b_client_states_partnerId_clientKey_key" ON "b2b_client_states"("partnerId", "clientKey");

-- CreateIndex
CREATE INDEX "b2b_client_states_partnerId_status_idx" ON "b2b_client_states"("partnerId", "status");

-- AddForeignKey
ALTER TABLE "b2b_client_states" ADD CONSTRAINT "b2b_client_states_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "b2b_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;
