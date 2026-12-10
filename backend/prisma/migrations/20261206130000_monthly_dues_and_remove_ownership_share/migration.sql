ALTER TABLE "apartment_ownerships" DROP COLUMN "ownershipPercentage";
ALTER TABLE "building_expenses" ADD COLUMN "billingMonth" TEXT;
CREATE UNIQUE INDEX "building_expenses_buildingId_category_billingMonth_key" ON "building_expenses"("buildingId", "category", "billingMonth");
