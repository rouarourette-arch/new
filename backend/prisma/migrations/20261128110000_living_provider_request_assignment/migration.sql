ALTER TABLE "household_maintenance" ADD COLUMN "providerAssignmentId" UUID;

CREATE INDEX "household_maintenance_providerAssignmentId_idx" ON "household_maintenance"("providerAssignmentId");

ALTER TABLE "household_maintenance"
ADD CONSTRAINT "household_maintenance_providerAssignmentId_fkey"
FOREIGN KEY ("providerAssignmentId") REFERENCES "provider_assignments"("id") ON DELETE SET NULL ON UPDATE CASCADE;