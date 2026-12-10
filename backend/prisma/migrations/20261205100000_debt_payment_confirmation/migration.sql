BEGIN;

CREATE TYPE "SettlementStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED');

ALTER TABLE "settlements"
  ADD COLUMN "status" "SettlementStatus" NOT NULL DEFAULT 'CONFIRMED',
  ADD COLUMN "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "decidedAt" TIMESTAMP(3),
  ADD COLUMN "decisionById" UUID,
  ADD COLUMN "rejectionReason" TEXT;

CREATE INDEX "settlements_debtId_status_idx" ON "settlements"("debtId", "status");

ALTER TABLE "settlements"
  ADD CONSTRAINT "settlements_decisionById_fkey"
  FOREIGN KEY ("decisionById") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
