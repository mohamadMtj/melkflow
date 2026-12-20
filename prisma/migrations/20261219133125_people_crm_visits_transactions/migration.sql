-- CreateEnum
CREATE TYPE "PersonRole" AS ENUM ('buyer', 'seller', 'tenant');

-- CreateEnum
CREATE TYPE "CustomerRoleSource" AS ENUM ('manual', 'inferred');

-- CreateEnum
CREATE TYPE "PropertyRelationshipType" AS ENUM ('legal_owner', 'seller', 'landlord', 'representative', 'agency_listing');

-- CreateEnum
CREATE TYPE "VisitStatus" AS ENUM ('scheduled', 'completed', 'cancelled', 'no_show');

-- CreateEnum
CREATE TYPE "VisitInterestLevel" AS ENUM ('none', 'low', 'medium', 'high');

-- CreateEnum
CREATE TYPE "VisitDecision" AS ENUM ('liked', 'considering', 'rejected');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('pending', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "TransactionPartyRole" AS ENUM ('buyer', 'seller', 'landlord', 'tenant', 'representative');

-- DropIndex
DROP INDEX "CustomerRequirement_customerId_key";

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "phoneNormalized" TEXT;

-- AlterTable
ALTER TABLE "CustomerRequirement" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "isPrimary" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "title" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "FollowUp" ADD COLUMN     "visitItemId" TEXT;

-- CreateTable
CREATE TABLE "CustomerRole" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "role" "PersonRole" NOT NULL,
    "source" "CustomerRoleSource" NOT NULL DEFAULT 'manual',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerPhone" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "phoneNormalized" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerPhone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyRelationship" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "relationshipType" "PropertyRelationshipType" NOT NULL,
    "sharePercent" INTEGER,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT NOT NULL DEFAULT '',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertyRelationship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyVisit" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "agentId" TEXT,
    "visitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "VisitStatus" NOT NULL DEFAULT 'scheduled',
    "overallFeedback" TEXT NOT NULL DEFAULT '',
    "requestKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertyVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyVisitItem" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "interestLevel" "VisitInterestLevel" NOT NULL DEFAULT 'none',
    "decision" "VisitDecision" NOT NULL DEFAULT 'considering',
    "feedback" TEXT NOT NULL DEFAULT '',
    "nextStep" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertyVisitItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyTransaction" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "agentId" TEXT,
    "dealType" "DealType" NOT NULL,
    "status" "TransactionStatus" NOT NULL DEFAULT 'pending',
    "transactionDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalPrice" BIGINT,
    "finalDeposit" BIGINT,
    "finalMonthlyRent" BIGINT,
    "commissionAmount" BIGINT,
    "contractRef" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertyTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyTransactionParty" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "role" "TransactionPartyRole" NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "sharePercent" INTEGER,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PropertyTransactionParty_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomerRole_workspaceId_role_idx" ON "CustomerRole"("workspaceId", "role");

-- CreateIndex
CREATE INDEX "CustomerRole_workspaceId_customerId_idx" ON "CustomerRole"("workspaceId", "customerId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerRole_customerId_role_key" ON "CustomerRole"("customerId", "role");

-- CreateIndex
CREATE INDEX "CustomerPhone_workspaceId_customerId_idx" ON "CustomerPhone"("workspaceId", "customerId");

-- CreateIndex
CREATE INDEX "CustomerPhone_workspaceId_phoneNormalized_idx" ON "CustomerPhone"("workspaceId", "phoneNormalized");

-- CreateIndex
CREATE INDEX "PropertyRelationship_workspaceId_propertyId_endedAt_idx" ON "PropertyRelationship"("workspaceId", "propertyId", "endedAt");

-- CreateIndex
CREATE INDEX "PropertyRelationship_workspaceId_customerId_endedAt_idx" ON "PropertyRelationship"("workspaceId", "customerId", "endedAt");

-- CreateIndex
CREATE INDEX "PropertyRelationship_workspaceId_relationshipType_idx" ON "PropertyRelationship"("workspaceId", "relationshipType");

-- CreateIndex
CREATE INDEX "PropertyVisit_workspaceId_customerId_visitedAt_idx" ON "PropertyVisit"("workspaceId", "customerId", "visitedAt");

-- CreateIndex
CREATE INDEX "PropertyVisit_workspaceId_agentId_status_idx" ON "PropertyVisit"("workspaceId", "agentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyVisit_workspaceId_id_key" ON "PropertyVisit"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyVisit_workspaceId_requestKey_key" ON "PropertyVisit"("workspaceId", "requestKey");

-- CreateIndex
CREATE INDEX "PropertyVisitItem_workspaceId_propertyId_idx" ON "PropertyVisitItem"("workspaceId", "propertyId");

-- CreateIndex
CREATE INDEX "PropertyVisitItem_workspaceId_visitId_sortOrder_idx" ON "PropertyVisitItem"("workspaceId", "visitId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyVisitItem_visitId_propertyId_key" ON "PropertyVisitItem"("visitId", "propertyId");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyVisitItem_workspaceId_id_key" ON "PropertyVisitItem"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "PropertyTransaction_workspaceId_propertyId_status_idx" ON "PropertyTransaction"("workspaceId", "propertyId", "status");

-- CreateIndex
CREATE INDEX "PropertyTransaction_workspaceId_status_transactionDate_idx" ON "PropertyTransaction"("workspaceId", "status", "transactionDate");

-- CreateIndex
CREATE INDEX "PropertyTransaction_workspaceId_agentId_idx" ON "PropertyTransaction"("workspaceId", "agentId");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyTransaction_workspaceId_id_key" ON "PropertyTransaction"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "PropertyTransactionParty_workspaceId_customerId_role_idx" ON "PropertyTransactionParty"("workspaceId", "customerId", "role");

-- CreateIndex
CREATE INDEX "PropertyTransactionParty_workspaceId_transactionId_idx" ON "PropertyTransactionParty"("workspaceId", "transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyTransactionParty_transactionId_customerId_role_key" ON "PropertyTransactionParty"("transactionId", "customerId", "role");

-- CreateIndex
CREATE INDEX "Customer_workspaceId_phoneNormalized_idx" ON "Customer"("workspaceId", "phoneNormalized");

-- CreateIndex
CREATE INDEX "CustomerRequirement_customerId_idx" ON "CustomerRequirement"("customerId");

-- CreateIndex
CREATE INDEX "FollowUp_workspaceId_visitItemId_idx" ON "FollowUp"("workspaceId", "visitItemId");

-- AddForeignKey
ALTER TABLE "CustomerRole" ADD CONSTRAINT "CustomerRole_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerRole" ADD CONSTRAINT "CustomerRole_workspaceId_customerId_fkey" FOREIGN KEY ("workspaceId", "customerId") REFERENCES "Customer"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPhone" ADD CONSTRAINT "CustomerPhone_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPhone" ADD CONSTRAINT "CustomerPhone_workspaceId_customerId_fkey" FOREIGN KEY ("workspaceId", "customerId") REFERENCES "Customer"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyRelationship" ADD CONSTRAINT "PropertyRelationship_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyRelationship" ADD CONSTRAINT "PropertyRelationship_workspaceId_propertyId_fkey" FOREIGN KEY ("workspaceId", "propertyId") REFERENCES "Property"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyRelationship" ADD CONSTRAINT "PropertyRelationship_workspaceId_customerId_fkey" FOREIGN KEY ("workspaceId", "customerId") REFERENCES "Customer"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyVisit" ADD CONSTRAINT "PropertyVisit_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyVisit" ADD CONSTRAINT "PropertyVisit_workspaceId_customerId_fkey" FOREIGN KEY ("workspaceId", "customerId") REFERENCES "Customer"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyVisit" ADD CONSTRAINT "PropertyVisit_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "WorkspaceMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyVisitItem" ADD CONSTRAINT "PropertyVisitItem_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyVisitItem" ADD CONSTRAINT "PropertyVisitItem_workspaceId_visitId_fkey" FOREIGN KEY ("workspaceId", "visitId") REFERENCES "PropertyVisit"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyVisitItem" ADD CONSTRAINT "PropertyVisitItem_workspaceId_propertyId_fkey" FOREIGN KEY ("workspaceId", "propertyId") REFERENCES "Property"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyTransaction" ADD CONSTRAINT "PropertyTransaction_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyTransaction" ADD CONSTRAINT "PropertyTransaction_workspaceId_propertyId_fkey" FOREIGN KEY ("workspaceId", "propertyId") REFERENCES "Property"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyTransaction" ADD CONSTRAINT "PropertyTransaction_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "WorkspaceMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyTransactionParty" ADD CONSTRAINT "PropertyTransactionParty_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyTransactionParty" ADD CONSTRAINT "PropertyTransactionParty_workspaceId_transactionId_fkey" FOREIGN KEY ("workspaceId", "transactionId") REFERENCES "PropertyTransaction"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyTransactionParty" ADD CONSTRAINT "PropertyTransactionParty_workspaceId_customerId_fkey" FOREIGN KEY ("workspaceId", "customerId") REFERENCES "Customer"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowUp" ADD CONSTRAINT "FollowUp_visitItemId_fkey" FOREIGN KEY ("visitItemId") REFERENCES "PropertyVisitItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Prevent duplicate simultaneous pending transactions on the same property
CREATE UNIQUE INDEX "PropertyTransaction_active_pending_property_key"
  ON "PropertyTransaction"("workspaceId", "propertyId")
  WHERE "status" = 'pending';

-- Enforce same-workspace integrity for nullable WorkspaceMember and PropertyVisitItem references
CREATE OR REPLACE FUNCTION mf_check_visit_item_same_workspace()
RETURNS TRIGGER AS $$
DECLARE
  target_item_id TEXT;
  item_ws TEXT;
BEGIN
  target_item_id := to_jsonb(NEW) ->> TG_ARGV[0];
  IF target_item_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT "workspaceId" INTO item_ws
  FROM "PropertyVisitItem"
  WHERE "id" = target_item_id;

  IF item_ws IS NULL OR item_ws <> NEW."workspaceId" THEN
    RAISE EXCEPTION 'Cross-workspace visit item reference rejected on %.%', TG_TABLE_NAME, TG_ARGV[0]
      USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "FollowUp_visitItem_workspace_check"
  BEFORE INSERT OR UPDATE OF "workspaceId", "visitItemId" ON "FollowUp"
  FOR EACH ROW EXECUTE FUNCTION mf_check_visit_item_same_workspace('visitItemId');

CREATE TRIGGER "PropertyVisit_agent_workspace_check"
  BEFORE INSERT OR UPDATE OF "workspaceId", "agentId" ON "PropertyVisit"
  FOR EACH ROW EXECUTE FUNCTION mf_check_member_same_workspace('agentId');

CREATE TRIGGER "PropertyTransaction_agent_workspace_check"
  BEFORE INSERT OR UPDATE OF "workspaceId", "agentId" ON "PropertyTransaction"
  FOR EACH ROW EXECUTE FUNCTION mf_check_member_same_workspace('agentId');
