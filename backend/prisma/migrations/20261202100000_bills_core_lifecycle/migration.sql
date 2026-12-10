-- Additive Bills lifecycle fields. Existing bill rows retain their IDs and data.
ALTER TABLE "account_settings" ADD COLUMN "billReminders" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "household_bills"
  ADD COLUMN "category" TEXT NOT NULL DEFAULT 'Other',
  ADD COLUMN "provider" TEXT,
  ADD COLUMN "billingPeriod" TEXT,
  ADD COLUMN "frequency" TEXT,
  ADD COLUMN "issueDate" DATE,
  ADD COLUMN "assignedMemberId" UUID,
  ADD COLUMN "reminderDaysBefore" INTEGER NOT NULL DEFAULT 3,
  ALTER COLUMN "status" SET DEFAULT 'UNPAID';

ALTER TABLE "household_bills"
  ADD CONSTRAINT "household_bills_assignedMemberId_fkey"
  FOREIGN KEY ("assignedMemberId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "household_bills_assignedMemberId_idx" ON "household_bills"("assignedMemberId");

-- Payment snapshots remain readable if a bill or user is later removed.
CREATE TABLE "bill_payments" (
  "id" UUID NOT NULL,
  "billId" UUID,
  "payerId" UUID,
  "payerNameSnapshot" TEXT NOT NULL,
  "billNameSnapshot" TEXT NOT NULL,
  "workspaceId" UUID NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "paidAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "bill_payments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "bill_payments_billId_paidAt_idx" ON "bill_payments"("billId", "paidAt");
CREATE INDEX "bill_payments_workspaceId_paidAt_idx" ON "bill_payments"("workspaceId", "paidAt");

ALTER TABLE "bill_payments"
  ADD CONSTRAINT "bill_payments_billId_fkey"
  FOREIGN KEY ("billId") REFERENCES "household_bills"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "bill_payments_payerId_fkey"
  FOREIGN KEY ("payerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "bill_payments_workspaceId_fkey"
  FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One linked reminder per bill, and a dedupe key per recipient/event notification.
ALTER TABLE "reminders" ADD COLUMN "billId" UUID;
CREATE UNIQUE INDEX "reminders_billId_key" ON "reminders"("billId");
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_billId_fkey"
  FOREIGN KEY ("billId") REFERENCES "household_bills"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "notifications" ADD COLUMN "dedupeKey" TEXT;
CREATE UNIQUE INDEX "notifications_dedupeKey_key" ON "notifications"("dedupeKey");
