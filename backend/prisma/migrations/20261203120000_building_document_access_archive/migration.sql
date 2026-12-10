ALTER TABLE "building_documents"
  ADD COLUMN "description" TEXT,
  ADD COLUMN "documentDate" TIMESTAMP(3),
  ADD COLUMN "accessLevel" TEXT NOT NULL DEFAULT 'ALL_RESIDENTS',
  ADD COLUMN "archivedAt" TIMESTAMP(3);

CREATE INDEX "building_documents_buildingId_archivedAt_idx"
  ON "building_documents"("buildingId", "archivedAt");
