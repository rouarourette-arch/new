BEGIN;

-- Fail closed if legacy debts cannot be attached to their source household or
-- the amounts/statuses do not satisfy the lifecycle being introduced.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM debts d
    LEFT JOIN household_expenses e ON e.id = d."expenseId"
    WHERE e.id IS NULL OR e."householdId" IS NULL
  ) THEN
    RAISE EXCEPTION 'Manual debt migration stopped: a legacy debt has no source household';
  END IF;

  IF EXISTS (
    SELECT 1 FROM debts
    WHERE status NOT IN ('PENDING', 'UNPAID', 'PARTIALLY_PAID', 'PAID')
       OR amount <= 0
       OR "remainingAmount" < 0
       OR "remainingAmount" > amount
       OR (status IN ('PENDING', 'UNPAID') AND "remainingAmount" <> amount)
       OR (status = 'PARTIALLY_PAID' AND NOT ("remainingAmount" > 0 AND "remainingAmount" < amount))
       OR (status = 'PAID' AND "remainingAmount" <> 0)
  ) THEN
    RAISE EXCEPTION 'Manual debt migration stopped: a legacy debt has invalid amount or status data';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM debts d
    LEFT JOIN expense_shares s
      ON s."expenseId" = d."expenseId" AND s."userId" = d."debtorId"
    WHERE s.id IS NULL OR s."shareAmount" <> d.amount
  ) THEN
    RAISE EXCEPTION 'Manual debt migration stopped: a legacy debt does not match its expense share';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM debts d
    JOIN household_expenses e ON e.id = d."expenseId"
    WHERE NOT EXISTS (
      SELECT 1 FROM memberships m
      WHERE m."workspaceId" = e."householdId" AND m."userId" = d."debtorId"
    ) OR NOT EXISTS (
      SELECT 1 FROM memberships m
      WHERE m."workspaceId" = e."householdId" AND m."userId" = d."creditorId"
    )
  ) THEN
    RAISE EXCEPTION 'Manual debt migration stopped: a legacy debt participant is not linked to its household';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM debts d
    LEFT JOIN settlements s ON s."debtId" = d.id
    GROUP BY d.id, d.amount, d."remainingAmount"
    HAVING COALESCE(SUM(s.amount), 0) <> d.amount - d."remainingAmount"
  ) THEN
    RAISE EXCEPTION 'Manual debt migration stopped: settlements do not reconcile to debt balances';
  END IF;
END $$;

CREATE TYPE "DebtSource" AS ENUM ('EXPENSE', 'MANUAL');
CREATE TYPE "DebtStatus" AS ENUM ('PENDING', 'PARTIALLY_PAID', 'PAID');

ALTER TABLE "debts"
  ADD COLUMN "householdId" UUID,
  ADD COLUMN "source" "DebtSource" NOT NULL DEFAULT 'EXPENSE',
  ADD COLUMN "description" TEXT,
  ADD COLUMN "dueDate" DATE,
  ADD COLUMN "createdAt" TIMESTAMP(3),
  ADD COLUMN "createdById" UUID;

UPDATE "debts" d
SET "householdId" = e."householdId",
    status = CASE WHEN d.status = 'UNPAID' THEN 'PENDING' ELSE d.status END
FROM "household_expenses" e
WHERE e.id = d."expenseId";

ALTER TABLE "debts"
  ALTER COLUMN "householdId" SET NOT NULL,
  ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN "expenseId" DROP NOT NULL,
  ALTER COLUMN status TYPE "DebtStatus"
    USING status::"DebtStatus";

CREATE UNIQUE INDEX "household_expenses_id_householdId_key"
  ON "household_expenses" (id, "householdId");
CREATE INDEX "debts_householdId_status_idx" ON "debts" ("householdId", status);
CREATE INDEX "debts_householdId_debtorId_idx" ON "debts" ("householdId", "debtorId");
CREATE INDEX "debts_householdId_creditorId_idx" ON "debts" ("householdId", "creditorId");
CREATE INDEX "debts_expenseId_idx" ON "debts" ("expenseId");
CREATE INDEX "debts_createdById_idx" ON "debts" ("createdById");

ALTER TABLE "debts" DROP CONSTRAINT "debts_expenseId_fkey";
ALTER TABLE "debts"
  ADD CONSTRAINT "debts_householdId_fkey"
    FOREIGN KEY ("householdId") REFERENCES "households"("workspaceId") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "debts_expenseId_householdId_fkey"
    FOREIGN KEY ("expenseId", "householdId") REFERENCES "household_expenses"(id, "householdId") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "debts_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "users"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "debts_amount_positive_check" CHECK (amount > 0),
  ADD CONSTRAINT "debts_remaining_range_check" CHECK ("remainingAmount" >= 0 AND "remainingAmount" <= amount),
  ADD CONSTRAINT "debts_status_amount_check" CHECK (
    (status = 'PENDING' AND "remainingAmount" = amount)
    OR (status = 'PARTIALLY_PAID' AND "remainingAmount" > 0 AND "remainingAmount" < amount)
    OR (status = 'PAID' AND "remainingAmount" = 0)
  ),
  ADD CONSTRAINT "debts_source_relation_check" CHECK (
    (source = 'EXPENSE' AND "expenseId" IS NOT NULL)
    OR (source = 'MANUAL' AND "expenseId" IS NULL AND "createdById" IS NOT NULL
        AND "debtorId" <> "creditorId" AND description IS NOT NULL AND length(btrim(description)) > 0)
  );

COMMIT;
