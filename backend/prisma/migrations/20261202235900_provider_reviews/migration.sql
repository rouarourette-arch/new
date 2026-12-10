CREATE TABLE "provider_reviews" (
    "id" UUID NOT NULL,
    "interventionId" UUID NOT NULL,
    "serviceProviderId" UUID NOT NULL,
    "buildingId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "review" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "provider_reviews_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "provider_reviews_rating_range_check" CHECK ("rating" BETWEEN 1 AND 5),
    CONSTRAINT "provider_reviews_interventionId_fkey" FOREIGN KEY ("interventionId") REFERENCES "interventions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "provider_reviews_serviceProviderId_fkey" FOREIGN KEY ("serviceProviderId") REFERENCES "service_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "provider_reviews_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "provider_reviews_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "provider_reviews_interventionId_key" ON "provider_reviews"("interventionId");
CREATE INDEX "provider_reviews_serviceProviderId_buildingId_createdAt_idx" ON "provider_reviews"("serviceProviderId", "buildingId", "createdAt");
CREATE INDEX "provider_reviews_buildingId_createdAt_idx" ON "provider_reviews"("buildingId", "createdAt");
