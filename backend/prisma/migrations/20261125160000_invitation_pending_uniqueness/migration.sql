CREATE UNIQUE INDEX "invitations_one_pending_email_per_workspace"
ON "invitations" ("workspaceId", lower("email"))
WHERE "status" = 'PENDING';
