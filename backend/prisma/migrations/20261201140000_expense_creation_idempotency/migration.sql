ALTER TABLE "household_expenses"
  ADD COLUMN "creationRequestId" UUID;

CREATE UNIQUE INDEX "household_expenses_creationRequestId_key"
  ON "household_expenses" ("creationRequestId");
