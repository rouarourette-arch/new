ALTER TABLE "shopping_lists"
  ADD COLUMN "listType" TEXT NOT NULL DEFAULT 'RESTOCK',
  ADD COLUMN "monthKey" TEXT;

ALTER TABLE "shopping_items"
  ADD COLUMN "status" TEXT NOT NULL DEFAULT 'APPROVED';

CREATE UNIQUE INDEX "shopping_lists_householdId_monthKey_monthly_key"
  ON "shopping_lists"("householdId", "monthKey")
  WHERE "listType" = 'MONTHLY' AND "monthKey" IS NOT NULL;

CREATE TABLE "shopping_item_history" (
  "id" UUID NOT NULL,
  "action" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actorId" UUID,
  "actorName" TEXT NOT NULL,
  "itemId" UUID,
  "listId" UUID,
  "workspaceId" UUID NOT NULL,
  "itemName" TEXT NOT NULL,
  "details" JSONB,
  CONSTRAINT "shopping_item_history_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "shopping_item_history_workspaceId_listId_createdAt_idx"
  ON "shopping_item_history"("workspaceId", "listId", "createdAt");
CREATE INDEX "shopping_item_history_itemId_createdAt_idx"
  ON "shopping_item_history"("itemId", "createdAt");

ALTER TABLE "shopping_item_history"
  ADD CONSTRAINT "shopping_item_history_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "shopping_item_history_itemId_fkey"
  FOREIGN KEY ("itemId") REFERENCES "shopping_items"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "shopping_item_history_listId_fkey"
  FOREIGN KEY ("listId") REFERENCES "shopping_lists"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "shopping_item_history_workspaceId_fkey"
  FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
