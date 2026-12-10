-- CreateEnum
CREATE TYPE "ContributionActionType" AS ENUM (
  'TASK_COMPLETED',
  'CHORE_COMPLETED',
  'SHOPPING_ITEM_PURCHASED',
  'BILL_PAYMENT_RECORDED',
  'DEBT_SETTLEMENT_PAID',
  'FACILITY_INSPECTION_RECORDED',
  'ONBOARDING_ITEM_COMPLETED',
  'RULE_ACKNOWLEDGED',
  'MAINTENANCE_CONFIRMED'
);

-- CreateTable
CREATE TABLE "household_contribution_points" (
    "id" UUID NOT NULL,
    "householdId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "actionType" "ContributionActionType" NOT NULL,
    "points" INTEGER NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" UUID NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "household_contribution_points_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "household_contribution_points_householdId_userId_idx" ON "household_contribution_points"("householdId", "userId");

-- CreateIndex
CREATE INDEX "household_contribution_points_householdId_createdAt_idx" ON "household_contribution_points"("householdId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "household_contribution_points_householdId_idempotencyKey_key" ON "household_contribution_points"("householdId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "household_contribution_points" ADD CONSTRAINT "household_contribution_points_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "households"("workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "household_contribution_points" ADD CONSTRAINT "household_contribution_points_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
