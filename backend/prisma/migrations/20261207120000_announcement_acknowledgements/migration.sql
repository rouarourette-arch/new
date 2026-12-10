CREATE TABLE "announcement_acknowledgements" (
    "id" UUID NOT NULL,
    "announcementId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_acknowledgements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "announcement_acknowledgements_announcementId_userId_key"
ON "announcement_acknowledgements"("announcementId", "userId");

CREATE INDEX "announcement_acknowledgements_userId_acknowledgedAt_idx"
ON "announcement_acknowledgements"("userId", "acknowledgedAt");

ALTER TABLE "announcement_acknowledgements"
ADD CONSTRAINT "announcement_acknowledgements_announcementId_fkey"
FOREIGN KEY ("announcementId") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "announcement_acknowledgements"
ADD CONSTRAINT "announcement_acknowledgements_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
