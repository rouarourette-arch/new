-- CreateEnum
CREATE TYPE "ChoreFrequency" AS ENUM ('DAILY', 'WEEKLY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "ChoreTemplateState" AS ENUM ('ACTIVE', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ChoreProposalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ChoreOccurrenceEventType" AS ENUM ('CREATED', 'STATUS_CHANGED', 'COMPLETED', 'CANCELLED', 'REASSIGNED');

-- AlterTable
ALTER TABLE "workspaces" ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'Africa/Tunis';

-- CreateTable
CREATE TABLE "chore_templates" (
    "id" UUID NOT NULL,
    "householdId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "frequency" "ChoreFrequency" NOT NULL,
    "customIntervalDays" INTEGER,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "dueOffsetDays" INTEGER NOT NULL DEFAULT 0,
    "state" "ChoreTemplateState" NOT NULL DEFAULT 'ACTIVE',
    "creatorId" UUID,
    "creatorNameSnapshot" TEXT,
    "nextSequence" INTEGER NOT NULL DEFAULT 1,
    "nextRotationUserId" UUID,
    "rotationVersion" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chore_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chore_rotation_members" (
    "id" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chore_rotation_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chore_occurrences" (
    "id" UUID NOT NULL,
    "householdId" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "scheduledDate" DATE NOT NULL,
    "dueDate" DATE,
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "assignedUserId" UUID,
    "assignedUserNameSnapshot" TEXT,
    "completedAt" TIMESTAMP(3),
    "completedById" UUID,
    "completedByNameSnapshot" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" UUID,
    "cancelledByNameSnapshot" TEXT,
    "cancellationReason" TEXT,
    "rotationVersion" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chore_occurrences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chore_occurrence_events" (
    "id" UUID NOT NULL,
    "occurrenceId" UUID NOT NULL,
    "actorId" UUID,
    "actorNameSnapshot" TEXT,
    "eventType" "ChoreOccurrenceEventType" NOT NULL,
    "previousStatus" "TaskStatus",
    "newStatus" "TaskStatus",
    "previousAssigneeId" UUID,
    "previousAssigneeName" TEXT,
    "newAssigneeId" UUID,
    "newAssigneeName" TEXT,
    "note" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chore_occurrence_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chore_proposals" (
    "id" UUID NOT NULL,
    "householdId" UUID NOT NULL,
    "proposerId" UUID,
    "proposerNameSnapshot" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "frequency" "ChoreFrequency" NOT NULL,
    "customIntervalDays" INTEGER,
    "rotationMemberUserIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "dueOffsetDays" INTEGER NOT NULL DEFAULT 0,
    "status" "ChoreProposalStatus" NOT NULL DEFAULT 'PENDING',
    "reviewerId" UUID,
    "reviewerNameSnapshot" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "approvedTemplateId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chore_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "chore_templates_householdId_state_idx" ON "chore_templates"("householdId", "state");

-- CreateIndex
CREATE INDEX "chore_templates_householdId_startDate_idx" ON "chore_templates"("householdId", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "chore_templates_id_householdId_key" ON "chore_templates"("id", "householdId");

-- CreateIndex
CREATE INDEX "chore_rotation_members_userId_templateId_idx" ON "chore_rotation_members"("userId", "templateId");

-- CreateIndex
CREATE UNIQUE INDEX "chore_rotation_members_templateId_userId_key" ON "chore_rotation_members"("templateId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "chore_rotation_members_templateId_position_key" ON "chore_rotation_members"("templateId", "position");

-- CreateIndex
CREATE INDEX "chore_occurrences_householdId_status_dueDate_idx" ON "chore_occurrences"("householdId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "chore_occurrences_assignedUserId_status_dueDate_idx" ON "chore_occurrences"("assignedUserId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "chore_occurrences_templateId_scheduledDate_idx" ON "chore_occurrences"("templateId", "scheduledDate");

-- CreateIndex
CREATE UNIQUE INDEX "chore_occurrences_templateId_sequence_key" ON "chore_occurrences"("templateId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "chore_occurrences_templateId_scheduledDate_key" ON "chore_occurrences"("templateId", "scheduledDate");

-- CreateIndex
CREATE INDEX "chore_occurrence_events_occurrenceId_createdAt_idx" ON "chore_occurrence_events"("occurrenceId", "createdAt");

-- CreateIndex
CREATE INDEX "chore_occurrence_events_actorId_createdAt_idx" ON "chore_occurrence_events"("actorId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "chore_occurrence_events_occurrenceId_idempotencyKey_key" ON "chore_occurrence_events"("occurrenceId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "chore_proposals_householdId_status_createdAt_idx" ON "chore_proposals"("householdId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "chore_proposals_proposerId_createdAt_idx" ON "chore_proposals"("proposerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "chore_proposals_approvedTemplateId_householdId_key" ON "chore_proposals"("approvedTemplateId", "householdId");

-- AddForeignKey
ALTER TABLE "chore_templates" ADD CONSTRAINT "chore_templates_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "households"("workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_templates" ADD CONSTRAINT "chore_templates_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The cursor references a user, not a roster row, so roster replacement can preserve it.
ALTER TABLE "chore_templates" ADD CONSTRAINT "chore_templates_nextRotationUserId_fkey" FOREIGN KEY ("nextRotationUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_rotation_members" ADD CONSTRAINT "chore_rotation_members_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "chore_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_rotation_members" ADD CONSTRAINT "chore_rotation_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_occurrences" ADD CONSTRAINT "chore_occurrences_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "households"("workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_occurrences" ADD CONSTRAINT "chore_occurrences_templateId_householdId_fkey" FOREIGN KEY ("templateId", "householdId") REFERENCES "chore_templates"("id", "householdId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_occurrences" ADD CONSTRAINT "chore_occurrences_assignedUserId_fkey" FOREIGN KEY ("assignedUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_occurrences" ADD CONSTRAINT "chore_occurrences_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_occurrences" ADD CONSTRAINT "chore_occurrences_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_occurrence_events" ADD CONSTRAINT "chore_occurrence_events_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "chore_occurrences"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_occurrence_events" ADD CONSTRAINT "chore_occurrence_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_proposals" ADD CONSTRAINT "chore_proposals_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "households"("workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_proposals" ADD CONSTRAINT "chore_proposals_proposerId_fkey" FOREIGN KEY ("proposerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_proposals" ADD CONSTRAINT "chore_proposals_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chore_proposals" ADD CONSTRAINT "chore_proposals_approvedTemplateId_householdId_fkey" FOREIGN KEY ("approvedTemplateId", "householdId") REFERENCES "chore_templates"("id", "householdId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Keep recurrence configuration valid at the database boundary as well as in future service validation.
ALTER TABLE "chore_templates"
  ADD CONSTRAINT "chore_templates_custom_interval_check"
    CHECK (("frequency" = 'CUSTOM' AND "customIntervalDays" > 0) OR ("frequency" <> 'CUSTOM' AND "customIntervalDays" IS NULL)),
  ADD CONSTRAINT "chore_templates_date_range_check"
    CHECK ("endDate" IS NULL OR "endDate" >= "startDate"),
  ADD CONSTRAINT "chore_templates_due_offset_check"
    CHECK ("dueOffsetDays" >= 0),
  ADD CONSTRAINT "chore_templates_sequence_check"
    CHECK ("nextSequence" > 0),
  ADD CONSTRAINT "chore_templates_rotation_version_check"
    CHECK ("rotationVersion" > 0);

ALTER TABLE "chore_proposals"
  ADD CONSTRAINT "chore_proposals_custom_interval_check"
    CHECK (("frequency" = 'CUSTOM' AND "customIntervalDays" > 0) OR ("frequency" <> 'CUSTOM' AND "customIntervalDays" IS NULL)),
  ADD CONSTRAINT "chore_proposals_date_range_check"
    CHECK ("endDate" IS NULL OR "endDate" >= "startDate"),
  ADD CONSTRAINT "chore_proposals_due_offset_check"
    CHECK ("dueOffsetDays" >= 0);

ALTER TABLE "chore_occurrences"
  ADD CONSTRAINT "chore_occurrences_sequence_check"
    CHECK ("sequence" > 0),
  ADD CONSTRAINT "chore_occurrences_rotation_version_check"
    CHECK ("rotationVersion" > 0);
