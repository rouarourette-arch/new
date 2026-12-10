ALTER TABLE "household_expenses" ADD COLUMN "createdById" UUID;

CREATE INDEX "household_expenses_createdById_idx" ON "household_expenses"("createdById");

ALTER TABLE "household_expenses"
ADD CONSTRAINT "household_expenses_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
