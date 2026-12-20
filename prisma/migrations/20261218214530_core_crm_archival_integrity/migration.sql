-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Customer_workspaceId_archivedAt_idx" ON "Customer"("workspaceId", "archivedAt");

-- CreateIndex
CREATE INDEX "FollowUp_workspaceId_customerId_idx" ON "FollowUp"("workspaceId", "customerId");

-- Enforce same-workspace integrity for nullable WorkspaceMember and Property references
-- (Keeps single-column ON DELETE SET NULL safe without nullifying non-null workspaceId)

CREATE OR REPLACE FUNCTION mf_check_member_same_workspace()
RETURNS TRIGGER AS $$
DECLARE
  target_member_id TEXT;
  member_ws TEXT;
BEGIN
  target_member_id := to_jsonb(NEW) ->> TG_ARGV[0];
  IF target_member_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT "workspaceId" INTO member_ws
  FROM "WorkspaceMember"
  WHERE "id" = target_member_id;

  IF member_ws IS NULL OR member_ws <> NEW."workspaceId" THEN
    RAISE EXCEPTION 'Cross-workspace member reference rejected on %.%', TG_TABLE_NAME, TG_ARGV[0]
      USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION mf_check_property_same_workspace()
RETURNS TRIGGER AS $$
DECLARE
  target_property_id TEXT;
  property_ws TEXT;
BEGIN
  target_property_id := to_jsonb(NEW) ->> TG_ARGV[0];
  IF target_property_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT "workspaceId" INTO property_ws
  FROM "Property"
  WHERE "id" = target_property_id;

  IF property_ws IS NULL OR property_ws <> NEW."workspaceId" THEN
    RAISE EXCEPTION 'Cross-workspace property reference rejected on %.%', TG_TABLE_NAME, TG_ARGV[0]
      USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Property_agent_workspace_check"
  BEFORE INSERT OR UPDATE OF "workspaceId", "agentId" ON "Property"
  FOR EACH ROW EXECUTE FUNCTION mf_check_member_same_workspace('agentId');

CREATE TRIGGER "Customer_agent_workspace_check"
  BEFORE INSERT OR UPDATE OF "workspaceId", "agentId" ON "Customer"
  FOR EACH ROW EXECUTE FUNCTION mf_check_member_same_workspace('agentId');

CREATE TRIGGER "CustomerInteraction_actor_workspace_check"
  BEFORE INSERT OR UPDATE OF "workspaceId", "actorId" ON "CustomerInteraction"
  FOR EACH ROW EXECUTE FUNCTION mf_check_member_same_workspace('actorId');

CREATE TRIGGER "CustomerInteraction_property_workspace_check"
  BEFORE INSERT OR UPDATE OF "workspaceId", "propertyId" ON "CustomerInteraction"
  FOR EACH ROW EXECUTE FUNCTION mf_check_property_same_workspace('propertyId');

CREATE TRIGGER "FollowUp_assignee_workspace_check"
  BEFORE INSERT OR UPDATE OF "workspaceId", "assigneeId" ON "FollowUp"
  FOR EACH ROW EXECUTE FUNCTION mf_check_member_same_workspace('assigneeId');

CREATE TRIGGER "FollowUp_property_workspace_check"
  BEFORE INSERT OR UPDATE OF "workspaceId", "propertyId" ON "FollowUp"
  FOR EACH ROW EXECUTE FUNCTION mf_check_property_same_workspace('propertyId');

CREATE TRIGGER "PropertyShare_createdBy_workspace_check"
  BEFORE INSERT OR UPDATE OF "workspaceId", "createdById" ON "PropertyShare"
  FOR EACH ROW EXECUTE FUNCTION mf_check_member_same_workspace('createdById');
