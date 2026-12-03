ALTER TABLE "workspaces"
ADD COLUMN "isDiscoverable" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "allowJoinRequests" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "workspaces_status_isDiscoverable_createdAt_idx"
ON "workspaces"("status", "isDiscoverable", "createdAt");
