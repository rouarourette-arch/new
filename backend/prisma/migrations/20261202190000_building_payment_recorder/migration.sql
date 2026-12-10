ALTER TABLE "building_payments"
ADD COLUMN "recordedById" UUID;

ALTER TABLE "building_payments"
ADD CONSTRAINT "building_payments_recordedById_fkey"
FOREIGN KEY ("recordedById") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "building_payments_recordedById_idx"
ON "building_payments"("recordedById");
