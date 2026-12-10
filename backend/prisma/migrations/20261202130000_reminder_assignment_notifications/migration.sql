-- Additive reminder assignment and notification preference fields.
ALTER TABLE "reminders" ADD COLUMN "assignedMemberId" UUID;
CREATE INDEX "reminders_assignedMemberId_idx" ON "reminders"("assignedMemberId");
ALTER TABLE "reminders"
  ADD CONSTRAINT "reminders_assignedMemberId_fkey"
  FOREIGN KEY ("assignedMemberId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "account_settings"
  ADD COLUMN "reminderNotifications" BOOLEAN NOT NULL DEFAULT true;
