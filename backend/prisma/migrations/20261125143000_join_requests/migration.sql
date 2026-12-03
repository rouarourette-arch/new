CREATE TYPE "JoinRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

CREATE TABLE "join_requests" (
    "id" UUID NOT NULL,
    "requesterId" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "status" "JoinRequestStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewerId" UUID,
    "reviewedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "join_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "join_requests_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "join_requests_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "join_requests_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "join_requests_requesterId_createdAt_idx" ON "join_requests"("requesterId", "createdAt");
CREATE INDEX "join_requests_workspaceId_status_createdAt_idx" ON "join_requests"("workspaceId", "status", "createdAt");
CREATE UNIQUE INDEX "join_requests_one_pending_per_user_workspace_idx" ON "join_requests"("requesterId", "workspaceId") WHERE "status" = 'PENDING';
