-- CreateTable
CREATE TABLE IF NOT EXISTS "user_sessions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "user_sessions_userId_key" ON "user_sessions"("userId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "user_sessions_tokenId_key" ON "user_sessions"("tokenId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "user_sessions_expiresAt_idx" ON "user_sessions"("expiresAt");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'user_sessions_userId_fkey'
    ) THEN
        ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

-- AlterTable invitations: add tokenHash, roleId, invitedById, acceptedAt, updatedAt safely
ALTER TABLE "invitations" ADD COLUMN IF NOT EXISTS "tokenHash" TEXT;
ALTER TABLE "invitations" ADD COLUMN IF NOT EXISTS "acceptedAt" TIMESTAMP(3);
ALTER TABLE "invitations" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "invitations" ADD COLUMN IF NOT EXISTS "roleId" UUID;
ALTER TABLE "invitations" ADD COLUMN IF NOT EXISTS "invitedById" UUID;

-- Backfill tokenHash from token if token column exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'invitations' AND column_name = 'token') THEN
        UPDATE "invitations" SET "tokenHash" = "token" WHERE "tokenHash" IS NULL;
        ALTER TABLE "invitations" DROP COLUMN "token";
    END IF;
END $$;

-- Backfill default role for any invitations missing roleId
DO $$
DECLARE
    default_role_id UUID;
BEGIN
    SELECT id INTO default_role_id FROM "roles" WHERE "workspaceId" IS NULL AND "name" = 'RESIDENT' LIMIT 1;
    IF default_role_id IS NOT NULL THEN
        UPDATE "invitations" SET "roleId" = default_role_id WHERE "roleId" IS NULL;
    END IF;
END $$;

-- Set NOT NULL constraints
ALTER TABLE "invitations" ALTER COLUMN "tokenHash" SET NOT NULL;
ALTER TABLE "invitations" ALTER COLUMN "roleId" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "invitations_tokenHash_key" ON "invitations"("tokenHash");
CREATE INDEX IF NOT EXISTS "invitations_workspaceId_idx" ON "invitations"("workspaceId");
CREATE INDEX IF NOT EXISTS "invitations_email_idx" ON "invitations"("email");
CREATE INDEX IF NOT EXISTS "invitations_workspaceId_status_idx" ON "invitations"("workspaceId", "status");
CREATE INDEX IF NOT EXISTS "invitations_expiresAt_idx" ON "invitations"("expiresAt");

-- AddForeignKeys
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'invitations_roleId_fkey'
    ) THEN
        ALTER TABLE "invitations" ADD CONSTRAINT "invitations_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'invitations_invitedById_fkey'
    ) THEN
        ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'invitations_workspaceId_fkey'
    ) THEN
        ALTER TABLE "invitations" ADD CONSTRAINT "invitations_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
