CREATE TYPE "ProviderAssignmentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'REVOKED');

ALTER TABLE "workspaces" ADD COLUMN "allowProviderAssignments" BOOLEAN NOT NULL DEFAULT false;
INSERT INTO "permissions" ("id", "code", "description") VALUES (gen_random_uuid(), 'provider_assignments:review', 'Review provider assignment requests') ON CONFLICT ("code") DO NOTHING;
ALTER TABLE "service_providers" ADD COLUMN "userId" UUID;
CREATE UNIQUE INDEX "service_providers_userId_key" ON "service_providers"("userId");
ALTER TABLE "service_providers" ADD CONSTRAINT "service_providers_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "provider_profiles" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "displayName" TEXT NOT NULL,
    "companyName" TEXT,
    "contactName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "serviceCategories" TEXT[] NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "provider_profiles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "provider_profiles_userId_key" ON "provider_profiles"("userId");
ALTER TABLE "provider_profiles" ADD CONSTRAINT "provider_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "provider_assignments" (
    "id" UUID NOT NULL,
    "providerProfileId" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "status" "ProviderAssignmentStatus" NOT NULL DEFAULT 'PENDING',
    "requestMessage" TEXT,
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "reviewedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "reviewerId" UUID,
    CONSTRAINT "provider_assignments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "provider_assignments_providerProfileId_createdAt_idx" ON "provider_assignments"("providerProfileId", "createdAt");
CREATE INDEX "provider_assignments_workspaceId_status_createdAt_idx" ON "provider_assignments"("workspaceId", "status", "createdAt");
CREATE UNIQUE INDEX "provider_assignments_one_pending_per_workspace" ON "provider_assignments"("providerProfileId", "workspaceId") WHERE "status" = 'PENDING';
ALTER TABLE "provider_assignments" ADD CONSTRAINT "provider_assignments_providerProfileId_fkey" FOREIGN KEY ("providerProfileId") REFERENCES "provider_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "provider_assignments" ADD CONSTRAINT "provider_assignments_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "provider_assignments" ADD CONSTRAINT "provider_assignments_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "provider_assignment_events" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "status" "ProviderAssignmentStatus" NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "provider_assignment_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "provider_assignment_events_assignmentId_createdAt_idx" ON "provider_assignment_events"("assignmentId", "createdAt");
ALTER TABLE "provider_assignment_events" ADD CONSTRAINT "provider_assignment_events_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "provider_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "provider_assignment_events" ADD CONSTRAINT "provider_assignment_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
