import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import {
  createCustomer,
  createCustomerRequirement,
  deleteCustomerRequirement,
  getCustomerProfile,
  getCustomerTimeline,
  setCustomerRoles,
  updateCustomerRequirement,
} from "../../src/lib/services/customer-service.js";
import {
  createPropertyRelationship,
  listPropertyRelationships,
} from "../../src/lib/services/property-relationship-service.js";
import {
  cancelVisit,
  createVisit,
  getVisitById,
  reopenVisit,
  updateVisit,
} from "../../src/lib/services/visit-service.js";
import {
  cancelTransaction,
  createTransaction,
  reverseTransaction,
  updateTransaction,
} from "../../src/lib/services/transaction-service.js";
import { createFollowUp, updateFollowUp } from "../../src/lib/services/followup-service.js";

function readBaseDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.join(process.cwd(), ".env");
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  const line = lines.find((l) => l.startsWith("DATABASE_URL="));
  if (!line) throw new Error("DATABASE_URL not found in environment or .env");
  return line.slice("DATABASE_URL=".length).trim().replace(/^["']|["']$/g, "");
}

function buildDbUrlWithDbName(baseUrl, dbName) {
  const url = new URL(baseUrl);
  url.pathname = `/${dbName}`;
  url.searchParams.delete("schema");
  return url.toString();
}

test("Real PostgreSQL integration suite (isolated temporary database)", async () => {
  const baseUrl = readBaseDatabaseUrl();
  const tempDbName = `melkflow_test_phase12_${Date.now()}`;
  const adminUrl = buildDbUrlWithDbName(baseUrl, "postgres");
  const testDbUrl = buildDbUrlWithDbName(baseUrl, tempDbName);

  const adminPrisma = new PrismaClient({ datasources: { db: { url: adminUrl } } });
  let testPrisma = null;

  try {
    await adminPrisma.$executeRawUnsafe(`CREATE DATABASE "${tempDbName}"`);

    const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
    execFileSync(npxBin, ["prisma", "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: testDbUrl },
      stdio: "pipe",
      shell: process.platform === "win32",
    });

    testPrisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });

    // Seed isolated workspaces, users, and members in TEMP db only
    const ws1 = await testPrisma.workspace.create({ data: { name: "WS 1" } });
    const ws2 = await testPrisma.workspace.create({ data: { name: "WS 2" } });

    const u1 = await testPrisma.user.create({ data: { name: "Owner 1", email: "o1@test.local", passwordHash: "h" } });
    const u2 = await testPrisma.user.create({ data: { name: "Agent 2", email: "a2@test.local", passwordHash: "h" } });
    const u3 = await testPrisma.user.create({ data: { name: "Owner WS2", email: "o2@test.local", passwordHash: "h" } });

    const mOwner = await testPrisma.workspaceMember.create({
      data: { workspaceId: ws1.id, userId: u1.id, role: "owner", status: "active", permissionPreset: "full" },
    });
    const mAgent = await testPrisma.workspaceMember.create({
      data: { workspaceId: ws1.id, userId: u2.id, role: "agent", status: "active", permissionPreset: "standard" },
    });
    const mWs2 = await testPrisma.workspaceMember.create({
      data: { workspaceId: ws2.id, userId: u3.id, role: "owner", status: "active", permissionPreset: "full" },
    });

    const ownerActor = { id: mOwner.id, workspaceId: ws1.id, role: "owner", status: "active" };
    const agentOwnActor = {
      id: mAgent.id,
      workspaceId: ws1.id,
      role: "agent",
      status: "active",
      permissions: [
        "properties.view",
        "properties.owners.view",
        "properties.owners.manage",
        "customers.view",
        "customers.edit",
        "visits.view",
        "visits.create",
        "visits.edit",
        "transactions.view",
        "transactions.create",
        "followups.view",
        "followups.create",
        "followups.edit",
      ],
      dataScopes: [
        { resource: "properties", viewScope: "workspace", manageScope: "own" },
        { resource: "customers", viewScope: "own", manageScope: "own" },
        { resource: "visits", viewScope: "workspace", manageScope: "own" },
        { resource: "transactions", viewScope: "workspace", manageScope: "own" },
        { resource: "followups", viewScope: "workspace", manageScope: "own" },
      ],
    };

    const propOwner = await testPrisma.property.create({
      data: {
        workspaceId: ws1.id,
        agentId: mOwner.id,
        code: "T-001",
        title: "ملک مالک",
        dealType: "sale",
        propertyType: "apartment",
        district: "ونک",
        area: 100,
        price: 10_000_000_000n,
      },
    });
    const propWs2 = await testPrisma.property.create({
      data: {
        workspaceId: ws2.id,
        agentId: mWs2.id,
        code: "T-002",
        title: "ملک WS2",
        dealType: "sale",
        propertyType: "apartment",
        district: "ونک",
        area: 100,
        price: 10_000_000_000n,
      },
    });

    const custOwnerRes = await createCustomer({
      actor: ownerActor,
      input: {
        name: "مشتری مالک",
        phone: "09121111111",
        agentId: mOwner.id,
        roles: ["buyer", "seller"],
        extraPhones: [{ phone: "۰۹۳۵۱۱۱۲۲۳۳", label: "همراه دوم" }],
        requirementsList: [
          { dealType: "sale", propertyType: "land", isPrimary: true },
          { dealType: "rent", propertyType: "apartment", isPrimary: true },
        ],
      },
      db: testPrisma,
    });
    assert.equal(custOwnerRes.ok, true);
    const custOwner = custOwnerRes.customer;
    assert.equal(custOwner.requirementsList.filter((r) => r.isPrimary).length, 1);

    const custAgent = await testPrisma.customer.create({
      data: { workspaceId: ws1.id, agentId: mAgent.id, name: "مشتری مشاور", phone: "09122222222" },
    });
    const custWs2 = await testPrisma.customer.create({
      data: { workspaceId: ws2.id, agentId: mWs2.id, name: "مشتری WS2", phone: "09123333333" },
    });

    // 1. Cross-workspace trigger rejections on real PostgreSQL (ERRCODE 23503 -> Prisma P2003)
    await assert.rejects(
      () =>
        testPrisma.propertyVisit.create({
          data: { workspaceId: ws1.id, customerId: custOwner.id, agentId: mWs2.id },
        }),
      (err) => err?.code === "P2003" || /23503|Cross-workspace member reference/i.test(String(err)),
    );
    await assert.rejects(
      () =>
        testPrisma.propertyTransaction.create({
          data: {
            workspaceId: ws1.id,
            propertyId: propOwner.id,
            agentId: mWs2.id,
            dealType: "sale",
            finalPrice: 10_000_000_000n,
          },
        }),
      (err) => err?.code === "P2003" || /23503|Cross-workspace member reference/i.test(String(err)),
    );

    // 2. Partial unique index: at most ONE primary requirement per customer
    await assert.rejects(
      () =>
        testPrisma.customerRequirement.create({
          data: {
            customerId: custOwner.id,
            dealType: "sale",
            propertyType: "villa",
            isPrimary: true,
          },
        }),
      /Unique constraint|23505/i,
    );

    // Switching primary atomically + deleting primary promotes next
    const secondReq = custOwner.requirementsList.find((r) => !r.isPrimary);
    const promoted = await updateCustomerRequirement({
      actor: ownerActor,
      customerId: custOwner.id,
      requirementId: secondReq.id,
      input: { isPrimary: true },
      db: testPrisma,
    });
    assert.equal(promoted.ok, true);
    await deleteCustomerRequirement({
      actor: ownerActor,
      customerId: custOwner.id,
      requirementId: secondReq.id,
      db: testPrisma,
    });
    const remainingReqs = await testPrisma.customerRequirement.findMany({ where: { customerId: custOwner.id } });
    assert.equal(remainingReqs.length, 1);
    assert.equal(remainingReqs[0].isPrimary, true);

    // 3. CHECK constraints on PropertyRelationship
    await assert.rejects(
      () =>
        testPrisma.propertyRelationship.create({
          data: {
            workspaceId: ws1.id,
            propertyId: propOwner.id,
            customerId: custOwner.id,
            relationshipType: "legal_owner",
            sharePercent: 150,
          },
        }),
      /sharePercent_check/i,
    );
    await assert.rejects(
      () =>
        testPrisma.propertyRelationship.create({
          data: {
            workspaceId: ws1.id,
            propertyId: propOwner.id,
            customerId: custOwner.id,
            relationshipType: "legal_owner",
            startedAt: new Date("2026-12-10T00:00:00Z"),
            endedAt: new Date("2026-12-01T00:00:00Z"),
          },
        }),
      /dates_check/i,
    );

    // 4. PropertyRelationship customer scope isolation on real DB
    await createPropertyRelationship({
      actor: ownerActor,
      propertyId: propOwner.id,
      input: { customerId: custOwner.id, relationshipType: "legal_owner", notes: "یادداشت محرمانه مالک" },
      db: testPrisma,
    });
    const relsForAgent = await listPropertyRelationships({
      actor: agentOwnActor,
      propertyId: propOwner.id,
      db: testPrisma,
    });
    assert.equal(relsForAgent.ok, true);
    assert.equal(relsForAgent.items[0].customer.name, undefined);
    assert.equal(relsForAgent.items[0].customer.phone, undefined);
    assert.equal(relsForAgent.items[0].notes, undefined);

    // 5. Real Visit + FollowUp.visitItemId trigger mismatch checks
    const visitRes = await createVisit({
      actor: ownerActor,
      input: {
        customerId: custOwner.id,
        status: "completed",
        overallFeedback: "بازخورد عادی واقعی",
        privateNotes: "استراتژی محرمانه واقعی",
        items: [{ propertyId: propOwner.id, interestLevel: "high", decision: "liked", feedback: "خوب", privateNotes: "محرمانه ملک" }],
      },
      db: testPrisma,
    });
    assert.equal(visitRes.ok, true);
    const visitItemId = visitRes.visit.items[0].id;

    // Trigger rejects mismatched customer on FollowUp.visitItemId (ERRCODE 23503 -> Prisma P2003)
    await assert.rejects(
      () =>
        testPrisma.followUp.create({
          data: {
            workspaceId: ws1.id,
            customerId: custAgent.id,
            visitItemId,
            title: "تست ناهماهنگ",
            dueDate: "2026-12-25",
          },
        }),
      (err) => err?.code === "P2003" || /23503|Visit item customer mismatch/i.test(String(err)),
    );

    // Valid FollowUp create + update with visitItemId
    const fuCreated = await createFollowUp({
      actor: ownerActor,
      input: { customerId: custOwner.id, visitItemId, title: "پیگیری بازدید", dueDate: "2026-12-25" },
      db: testPrisma,
    });
    assert.equal(fuCreated.ok, true);
    assert.equal(fuCreated.followup.visitItemId, visitItemId);

    const fuCleared = await updateFollowUp({
      actor: ownerActor,
      followupId: fuCreated.followup.id,
      input: { visitItemId: null },
      db: testPrisma,
    });
    assert.equal(fuCleared.ok, true);
    assert.equal(fuCleared.followup.visitItemId, null);

    // Private visit notes hidden from agent without visits.private_notes.view
    const agentVisit = await getVisitById({ actor: agentOwnActor, visitId: visitRes.visit.id, db: testPrisma });
    assert.equal(agentVisit.ok, true);
    assert.equal(agentVisit.visit.overallFeedback, "بازخورد عادی واقعی");
    assert.equal(agentVisit.visit.privateNotes, undefined);
    assert.equal(agentVisit.visit.items[0].privateNotes, undefined);

    // Agent cannot create visit for another agent's customer
    const deniedVisit = await createVisit({
      actor: agentOwnActor,
      input: { customerId: custOwner.id, items: [{ propertyId: propOwner.id }] },
      db: testPrisma,
    });
    assert.equal(deniedVisit.status, 403);

    // Cancelled visit lifecycle on real DB
    await cancelVisit({ actor: ownerActor, visitId: visitRes.visit.id, reason: "لغو تستی", db: testPrisma });
    const editCancelled = await updateVisit({ actor: ownerActor, visitId: visitRes.visit.id, input: { status: "completed" }, db: testPrisma });
    assert.equal(editCancelled.status, 409);
    const reopened = await reopenVisit({ actor: ownerActor, visitId: visitRes.visit.id, reason: "بازگشایی تستی", db: testPrisma });
    assert.equal(reopened.ok, true);

    // 6. Partial unique index on pending PropertyTransaction + completed lock + reversal
    const tx1 = await createTransaction({
      actor: ownerActor,
      input: {
        propertyId: propOwner.id,
        dealType: "sale",
        status: "pending",
        finalPrice: 11_000_000_000,
        commissionAmount: 150_000_000,
        notes: "یادداشت محرمانه معامله",
        parties: [
          { customerId: custAgent.id, role: "buyer", isPrimary: true },
          { customerId: custOwner.id, role: "seller", isPrimary: true },
        ],
      },
      db: testPrisma,
    });
    assert.equal(tx1.ok, true);

    // Direct DB insert of duplicate pending transaction rejected by partial unique index
    await assert.rejects(
      () =>
        testPrisma.propertyTransaction.create({
          data: {
            workspaceId: ws1.id,
            propertyId: propOwner.id,
            dealType: "sale",
            status: "pending",
            finalPrice: 12_000_000_000n,
          },
        }),
      /Unique constraint|23505/i,
    );

    const txCompleted = await updateTransaction({
      actor: ownerActor,
      transactionId: tx1.transaction.id,
      input: { status: "completed" },
      db: testPrisma,
    });
    assert.equal(txCompleted.ok, true);

    const propAfterComplete = await testPrisma.property.findUnique({ where: { id: propOwner.id } });
    assert.equal(propAfterComplete.status, "sold");

    const cancelBlocked = await cancelTransaction({ actor: ownerActor, transactionId: tx1.transaction.id, db: testPrisma });
    assert.equal(cancelBlocked.status, 409);

    const reversed = await reverseTransaction({
      actor: ownerActor,
      transactionId: tx1.transaction.id,
      reason: "فسخ قراردادی در تست واقعی",
      revertPropertyStatus: true,
      db: testPrisma,
    });
    assert.equal(reversed.ok, true);
    const propAfterReverse = await testPrisma.property.findUnique({ where: { id: propOwner.id } });
    assert.equal(propAfterReverse.status, "active");

    // 7. Customer profile & timeline cross-feature privacy verification
    const agentProfile = await getCustomerProfile({ actor: agentOwnActor, customerId: custAgent.id, db: testPrisma });
    assert.equal(agentProfile.ok, true);
    assert.equal(agentProfile.profile.allTransactions[0].commissionAmount, undefined);
    assert.equal(agentProfile.profile.allTransactions[0].notes, undefined);

    const timeline = await getCustomerTimeline({ actor: agentOwnActor, customerId: custAgent.id, page: 1, pageSize: 20, db: testPrisma });
    assert.equal(timeline.ok, true);
    assert.equal(timeline.items[0].note, "");

    // Silence unused vars linter
    assert.ok(propWs2.id && custWs2.id && createCustomerRequirement);
    await setCustomerRoles({ actor: ownerActor, customerId: custOwner.id, roles: ["buyer", "seller"], db: testPrisma });
  } finally {
    if (testPrisma) await testPrisma.$disconnect();
    await adminPrisma.$executeRawUnsafe(`
      SELECT pg_terminate_backend(pid)
      FROM pg_stat_activity
      WHERE datname = '${tempDbName}' AND pid <> pg_backend_pid()
    `);
    await adminPrisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${tempDbName}"`);
    await adminPrisma.$disconnect();
  }
});
