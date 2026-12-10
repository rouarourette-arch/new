CREATE TABLE "contribution_adjustments" (
    "id" UUID NOT NULL,
    "contributionId" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" UUID,
    CONSTRAINT "contribution_adjustments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "contribution_adjustments_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "contributions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "contribution_adjustments_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "contribution_adjustments_contributionId_idx" ON "contribution_adjustments"("contributionId");
