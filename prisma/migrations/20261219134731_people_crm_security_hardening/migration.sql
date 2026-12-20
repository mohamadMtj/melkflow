-- AlterTable
ALTER TABLE "PropertyTransaction" ADD COLUMN     "reversalReason" TEXT,
ADD COLUMN     "reversedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PropertyVisit" ADD COLUMN     "cancellationReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "privateNotes" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "PropertyVisitItem" ADD COLUMN     "privateNotes" TEXT NOT NULL DEFAULT '';

-- Enforce at most one primary requirement per customer
CREATE UNIQUE INDEX "CustomerRequirement_one_primary_per_customer_key"
  ON "CustomerRequirement"("customerId")
  WHERE "isPrimary" = true;

-- Strengthen FollowUp.visitItemId integrity: verify workspaceId, customerId, and propertyId consistency
CREATE OR REPLACE FUNCTION mf_check_visit_item_same_workspace()
RETURNS TRIGGER AS $$
DECLARE
  target_item_id TEXT;
  item_ws TEXT;
  item_property_id TEXT;
  visit_customer_id TEXT;
BEGIN
  target_item_id := to_jsonb(NEW) ->> TG_ARGV[0];
  IF target_item_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT vi."workspaceId", vi."propertyId", v."customerId"
  INTO item_ws, item_property_id, visit_customer_id
  FROM "PropertyVisitItem" vi
  JOIN "PropertyVisit" v ON v."id" = vi."visitId"
  WHERE vi."id" = target_item_id;

  IF item_ws IS NULL OR item_ws <> NEW."workspaceId" THEN
    RAISE EXCEPTION 'Cross-workspace visit item reference rejected on %.%', TG_TABLE_NAME, TG_ARGV[0]
      USING ERRCODE = '23503';
  END IF;

  IF visit_customer_id <> NEW."customerId" THEN
    RAISE EXCEPTION 'Visit item customer mismatch on %.%', TG_TABLE_NAME, TG_ARGV[0]
      USING ERRCODE = '23503';
  END IF;

  IF NEW."propertyId" IS NOT NULL AND item_property_id <> NEW."propertyId" THEN
    RAISE EXCEPTION 'Visit item property mismatch on %.%', TG_TABLE_NAME, TG_ARGV[0]
      USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "FollowUp_visitItem_workspace_check" ON "FollowUp";
CREATE TRIGGER "FollowUp_visitItem_workspace_check"
  BEFORE INSERT OR UPDATE OF "workspaceId", "customerId", "propertyId", "visitItemId" ON "FollowUp"
  FOR EACH ROW EXECUTE FUNCTION mf_check_visit_item_same_workspace('visitItemId');

-- Domain integrity CHECK constraints
ALTER TABLE "PropertyRelationship"
  ADD CONSTRAINT "PropertyRelationship_sharePercent_check"
    CHECK ("sharePercent" IS NULL OR ("sharePercent" >= 1 AND "sharePercent" <= 100));

ALTER TABLE "PropertyRelationship"
  ADD CONSTRAINT "PropertyRelationship_dates_check"
    CHECK ("endedAt" IS NULL OR "endedAt" >= "startedAt");

ALTER TABLE "PropertyTransactionParty"
  ADD CONSTRAINT "PropertyTransactionParty_sharePercent_check"
    CHECK ("sharePercent" IS NULL OR ("sharePercent" >= 1 AND "sharePercent" <= 100));
