-- AlterTable
ALTER TABLE "reminders" ADD COLUMN IF NOT EXISTS "category" TEXT;

-- AlterTable
ALTER TABLE "calendar_events" ADD COLUMN IF NOT EXISTS "location" TEXT;

-- CreateTable
CREATE TABLE "household_rules" (
    "id" UUID NOT NULL,
    "householdId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "household_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rule_acknowledgments" (
    "id" UUID NOT NULL,
    "ruleId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rule_acknowledgments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onboarding_items" (
    "id" UUID NOT NULL,
    "householdId" UUID NOT NULL,
    "roommateName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "roomOrUnit" TEXT NOT NULL,
    "moveInDate" DATE,
    "assignedKeys" TEXT,
    "notes" TEXT,
    "welcomeGuideAcknowledged" BOOLEAN NOT NULL DEFAULT true,
    "checklistStatus" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
    "completedAt" TIMESTAMP(3),
    "completedById" UUID,
    "assignedToId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "onboarding_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guest_entries" (
    "id" UUID NOT NULL,
    "householdId" UUID NOT NULL,
    "hostId" UUID NOT NULL,
    "guestName" TEXT NOT NULL,
    "notes" TEXT,
    "arrivalDate" TIMESTAMP(3) NOT NULL,
    "departureDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'EXPECTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guest_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facilities" (
    "id" UUID NOT NULL,
    "householdId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT NOT NULL,
    "hours" TEXT,
    "equipment" TEXT,
    "guidelines" TEXT,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_inspections" (
    "id" UUID NOT NULL,
    "facilityId" UUID NOT NULL,
    "inspectorId" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "notes" TEXT,
    "inspectionDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "equipment_inspections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facility_issues" (
    "id" UUID NOT NULL,
    "facilityId" UUID NOT NULL,
    "reporterId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REPORTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facility_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facility_reservations" (
    "id" UUID NOT NULL,
    "facilityId" UUID NOT NULL,
    "reserverId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facility_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "household_maintenance" (
    "id" UUID NOT NULL,
    "householdId" UUID NOT NULL,
    "requestedById" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "urgency" TEXT NOT NULL,
    "room" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "household_maintenance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "household_rules_householdId_idx" ON "household_rules"("householdId");

-- CreateIndex
CREATE INDEX "rule_acknowledgments_ruleId_idx" ON "rule_acknowledgments"("ruleId");
CREATE INDEX "rule_acknowledgments_userId_idx" ON "rule_acknowledgments"("userId");
CREATE UNIQUE INDEX "rule_acknowledgments_ruleId_userId_key" ON "rule_acknowledgments"("ruleId", "userId");

-- CreateIndex
CREATE INDEX "onboarding_items_householdId_idx" ON "onboarding_items"("householdId");

-- CreateIndex
CREATE INDEX "guest_entries_householdId_idx" ON "guest_entries"("householdId");
CREATE INDEX "guest_entries_hostId_idx" ON "guest_entries"("hostId");

-- CreateIndex
CREATE INDEX "facilities_householdId_idx" ON "facilities"("householdId");

-- CreateIndex
CREATE INDEX "equipment_inspections_facilityId_idx" ON "equipment_inspections"("facilityId");

-- CreateIndex
CREATE INDEX "facility_issues_facilityId_idx" ON "facility_issues"("facilityId");

-- CreateIndex
CREATE INDEX "facility_reservations_facilityId_idx" ON "facility_reservations"("facilityId");
CREATE INDEX "facility_reservations_reserverId_idx" ON "facility_reservations"("reserverId");

-- CreateIndex
CREATE INDEX "household_maintenance_householdId_idx" ON "household_maintenance"("householdId");
CREATE INDEX "household_maintenance_requestedById_idx" ON "household_maintenance"("requestedById");

-- AddForeignKey
ALTER TABLE "household_rules" ADD CONSTRAINT "household_rules_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "households"("workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "household_rules" ADD CONSTRAINT "household_rules_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_acknowledgments" ADD CONSTRAINT "rule_acknowledgments_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "household_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "rule_acknowledgments" ADD CONSTRAINT "rule_acknowledgments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_items" ADD CONSTRAINT "onboarding_items_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "households"("workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "onboarding_items" ADD CONSTRAINT "onboarding_items_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "onboarding_items" ADD CONSTRAINT "onboarding_items_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_entries" ADD CONSTRAINT "guest_entries_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "households"("workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "guest_entries" ADD CONSTRAINT "guest_entries_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facilities" ADD CONSTRAINT "facilities_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "households"("workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_inspections" ADD CONSTRAINT "equipment_inspections_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "facilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "equipment_inspections" ADD CONSTRAINT "equipment_inspections_inspectorId_fkey" FOREIGN KEY ("inspectorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_issues" ADD CONSTRAINT "facility_issues_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "facilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "facility_issues" ADD CONSTRAINT "facility_issues_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_reservations" ADD CONSTRAINT "facility_reservations_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "facilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "facility_reservations" ADD CONSTRAINT "facility_reservations_reserverId_fkey" FOREIGN KEY ("reserverId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "household_maintenance" ADD CONSTRAINT "household_maintenance_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "households"("workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "household_maintenance" ADD CONSTRAINT "household_maintenance_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
