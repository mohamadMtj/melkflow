import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { generateOpaqueToken, hashToken } from "../../src/lib/auth/crypto.js";
import {
  INSUFFICIENT_DATA_MESSAGE,
  INTELLIGENCE_CONFIG,
} from "../../src/lib/intelligence/constants.js";
import {
  evaluateDataQualityWarnings,
  evaluateFollowUpAlerts,
  evaluateIntelligenceMatch,
  evaluatePriorityCustomer,
  evaluateSalesOpportunities,
  evaluateStaleProperties,
} from "../../src/lib/intelligence/evaluators.js";
import { getIntelligenceDashboard } from "../../src/lib/services/intelligence-service.js";

function readBaseDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.join(process.cwd(), ".env");
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  const line = lines.find((l) => l.startsWith("DATABASE_URL="));
  if (!line) throw new Error("DATABASE_URL not found in .env");
  return line.slice("DATABASE_URL=".length).trim().replace(/^["']|["']$/g, "");
}

function buildDbUrl(baseUrl, dbName) {
  const url = new URL(baseUrl);
  url.pathname = `/${dbName}`;
  url.searchParams.delete("schema");
  return url.toString();
}

async function waitForServer(baseUrl, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/login`, { redirect: "manual" });
      if (res.status === 200) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Next.js server failed to start at ${baseUrl}`);
}

test("Strict matching never treats unknown or missing values as matches", () => {
  const propMissingPrice = {
    id: "p1",
    dealType: "sale",
    propertyType: "apartment",
    district: "سعادت‌آباد",
    price: null,
    area: 120,
    bedrooms: 2,
  };
  const reqWithBudget = {
    dealType: "sale",
    propertyType: "apartment",
    budgetMax: 15000000000,
    locations: ["سعادت‌آباد"],
    minArea: 100,
    minBedrooms: 2,
    mustHave: [],
  };
  const res1 = evaluateIntelligenceMatch(propMissingPrice, reqWithBudget);
  assert.equal(res1.insufficientData, false);
  assert.ok(res1.missingCriteria.some((c) => c.key === "budget"));
  assert.ok(!res1.matchedCriteria.some((c) => c.key === "budget"));
  assert.ok(res1.unspecifiedCriteria.some((c) => c.key === "amenities"));

  // Too few specified criteria -> insufficientData
  const bareReq = { dealType: "sale" };
  const res2 = evaluateIntelligenceMatch(propMissingPrice, bareReq);
  assert.equal(res2.insufficientData, true);
  assert.equal(res2.score, null);
  assert.equal(res2.message, INSUFFICIENT_DATA_MESSAGE);

  // Conflict detected accurately
  const propOverBudget = {
    ...propMissingPrice,
    price: 25000000000,
    district: "پونک",
  };
  const res3 = evaluateIntelligenceMatch(propOverBudget, reqWithBudget);
  assert.ok(res3.conflictingCriteria.some((c) => c.key === "budget"));
  assert.ok(res3.conflictingCriteria.some((c) => c.key === "location"));
  assert.ok(res3.score < 60);
});

test("Priority customer scoring categorizes accurately and reports insufficient data", () => {
  const now = new Date("2026-12-20T12:00:00Z");

  // No signals at all -> insufficient (no misleading score!)
  const bareCustomer = {
    id: "c-bare",
    name: "بدون داده",
    status: "lead",
    priority: "medium",
    lastContactAt: now,
    requirements: [],
  };
  const bareEval = evaluatePriorityCustomer(bareCustomer, { now, todayDateKey: "2026-12-20" });
  assert.equal(bareEval.hasSufficientData, false);
  assert.equal(bareEval.score, null);
  assert.equal(bareEval.category, "insufficient");
  assert.equal(bareEval.message, INSUFFICIENT_DATA_MESSAGE);

  // High-intent customer with liked visit, high interest, overdue followup, strong match
  const hotCustomer = {
    id: "c-hot",
    name: "مشتری داغ",
    status: "negotiating",
    priority: "high",
    lastContactAt: new Date("2026-12-10T12:00:00Z"),
    requirements: [{ id: "r1", dealType: "sale", propertyType: "apartment" }],
  };
  const hotEval = evaluatePriorityCustomer(hotCustomer, {
    now,
    todayDateKey: "2026-12-20",
    bestMatchScore: 88,
    visits: [
      {
        status: "completed",
        visitedAt: new Date("2026-12-18T10:00:00Z"),
        items: [{ decision: "liked", interestLevel: "high" }],
      },
    ],
    followups: [{ status: "pending", dueDate: "2026-12-18" }],
  });
  assert.equal(hotEval.hasSufficientData, true);
  assert.equal(hotEval.category, "critical");
  assert.ok(hotEval.score >= INTELLIGENCE_CONFIG.priorityThresholds.critical);
  assert.ok(hotEval.reasons.length >= 4);
  assert.ok(hotEval.suggestedAction.includes("پیگیری عقب‌افتاده"));
});

test("Follow-up urgency, stale properties, opportunities, and duplicate phone detection", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  const today = "2026-12-20";

  const alerts = evaluateFollowUpAlerts({
    now,
    todayDateKey: today,
    followups: [
      { id: "f1", customerId: "c1", status: "pending", priority: "high", dueDate: "2026-12-15", title: "عقب" },
      { id: "f2", customerId: "c2", status: "pending", priority: "medium", dueDate: "2026-12-20", title: "امروز" },
      { id: "f3", customerId: "c3", status: "pending", priority: "low", dueDate: "2026-12-22", title: "نزدیک" },
    ],
    customers: [
      { id: "c4", name: "مهم بی‌پیگیری", status: "active", priority: "high", lastContactAt: now },
      { id: "c5", name: "قدیمی", status: "active", priority: "low", lastContactAt: new Date("2026-11-25T12:00:00Z") },
    ],
  });
  assert.ok(alerts.some((a) => a.alertType === "overdue" && a.severity === "critical"));
  assert.ok(alerts.some((a) => a.alertType === "due_today"));
  assert.ok(alerts.some((a) => a.alertType === "approaching"));
  assert.ok(alerts.some((a) => a.alertType === "important_no_followup" && a.customerId === "c4"));
  assert.ok(alerts.some((a) => a.alertType === "no_recent_contact" && a.customerId === "c5"));

  const stale = evaluateStaleProperties({
    now,
    properties: [
      {
        id: "p-stale",
        code: "S-1",
        title: "فایل قدیمی",
        district: "ونک",
        dealType: "sale",
        status: "active",
        price: null,
        description: "کوتاه",
        inquiriesCount: 0,
        imageCount: 0,
        createdAt: new Date("2026-09-01T00:00:00Z"),
        updatedAt: new Date("2026-10-01T00:00:00Z"),
      },
      {
        id: "p-sold",
        status: "sold",
        createdAt: new Date("2025-01-01T00:00:00Z"),
        updatedAt: new Date("2025-01-01T00:00:00Z"),
      },
    ],
    recentActivityByPropertyId: new Map(),
    matchCountByPropertyId: new Map(),
  });
  assert.equal(stale.length, 1);
  assert.equal(stale[0].propertyId, "p-stale");
  assert.ok(stale[0].missingFields.includes("تصویر"));
  assert.ok(stale[0].missingFields.includes("قیمت فروش"));

  // Completed transaction must NEVER appear as an active opportunity
  const opps = evaluateSalesOpportunities({
    now,
    canViewVisits: true,
    canViewFollowups: true,
    canViewTransactions: true,
    canCrossMatch: false,
    visits: [
      {
        id: "v1",
        customerId: "c1",
        status: "completed",
        visitedAt: new Date("2026-12-18T10:00:00Z"),
        items: [{ id: "vi1", propertyId: "p1", decision: "liked", interestLevel: "high", property: { title: "ملک ۱" } }],
      },
    ],
    followups: [],
    transactions: [
      { id: "tx-done", status: "completed", transactionDate: new Date("2026-12-01T00:00:00Z") },
      { id: "tx-pend", status: "pending", propertyId: "p2", transactionDate: new Date("2026-12-05T00:00:00Z"), property: { title: "ملک ۲" } },
    ],
  });
  assert.ok(opps.some((o) => o.type === "visited_no_followup"));
  assert.ok(opps.some((o) => o.id === "opp-pending-tx:tx-pend"));
  assert.ok(!opps.some((o) => o.id.includes("tx-done")));

  // Duplicate normalized phone (Persian + English digits)
  const warnings = evaluateDataQualityWarnings({
    canViewCustomers: true,
    canViewProperties: false,
    customers: [
      { id: "d1", name: "نفر اول", phone: "۰۹۱۲۳۴۵۶۷۸۹", phoneNormalized: "09123456789", extraPhones: [] },
      { id: "d2", name: "نفر دوم", phone: "09121111111", phoneNormalized: "09121111111", extraPhones: [{ phone: "09123456789", phoneNormalized: "09123456789" }] },
    ],
  });
  assert.ok(warnings.some((w) => w.warningType === "duplicate_phone"));
});

test("Real PostgreSQL & HTTP security test for /api/intelligence", async () => {
  const baseUrlDb = readBaseDatabaseUrl();
  const tempDbName = `melkflow_test_intel_${Date.now()}`;
  const testPort = 3196;
  const baseUrl = `http://127.0.0.1:${testPort}`;
  assert.match(tempDbName, /^melkflow_test_intel_\d+$/);

  const adminPrisma = new PrismaClient({
    datasources: { db: { url: buildDbUrl(baseUrlDb, "postgres") } },
  });
  const testDbUrl = buildDbUrl(baseUrlDb, tempDbName);
  let prisma = null;
  let serverProc = null;

  async function makeSession(userId, workspaceId) {
    const raw = generateOpaqueToken(32);
    await prisma.session.create({
      data: {
        userId,
        tokenHash: hashToken(raw),
        activeWorkspaceId: workspaceId,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    return `mf_session=${raw}`;
  }

  try {
    await adminPrisma.$executeRawUnsafe(`CREATE DATABASE "${tempDbName}"`);
    execFileSync("npx.cmd", ["prisma", "migrate", "deploy"], {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: testDbUrl },
      shell: true,
      stdio: "pipe",
    });

    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });

    const wsA = await prisma.workspace.create({ data: { name: "آژانس الف" } });
    const wsB = await prisma.workspace.create({ data: { name: "آژانس ب" } });

    const uOwner = await prisma.user.create({ data: { name: "مالک الف", email: "owner@intel.test", passwordHash: "x" } });
    const uMgr = await prisma.user.create({ data: { name: "مدیر محدود الف", email: "mgr@intel.test", passwordHash: "x" } });
    const uAgent = await prisma.user.create({ data: { name: "مشاور الف", email: "agent@intel.test", passwordHash: "x" } });
    const uPropOnly = await prisma.user.create({ data: { name: "فقط ملک", email: "proponly@intel.test", passwordHash: "x" } });
    const uOwnerB = await prisma.user.create({ data: { name: "مالک ب", email: "ownerb@intel.test", passwordHash: "x" } });

    const mOwner = await prisma.workspaceMember.create({
      data: { workspaceId: wsA.id, userId: uOwner.id, role: "owner", status: "active", permissionPreset: "full" },
    });
    const mMgr = await prisma.workspaceMember.create({
      data: { workspaceId: wsA.id, userId: uMgr.id, role: "manager", status: "active", permissionPreset: "custom" },
    });
    await prisma.workspaceMemberPermission.createMany({
      data: ["customers.view", "properties.view", "visits.view", "transactions.view", "followups.view"].map(
        (permission) => ({ memberId: mMgr.id, permission }),
      ),
    });
    await prisma.workspaceMemberDataScope.createMany({
      data: ["customers", "properties", "visits", "transactions", "followups", "customerInteractions"].map(
        (resource) => ({ memberId: mMgr.id, resource, viewScope: "workspace", manageScope: "own" }),
      ),
    });

    const mAgent = await prisma.workspaceMember.create({
      data: { workspaceId: wsA.id, userId: uAgent.id, role: "agent", status: "active", permissionPreset: "custom" },
    });
    await prisma.workspaceMemberPermission.createMany({
      data: ["customers.view", "properties.view", "visits.view", "followups.view"].map(
        (permission) => ({ memberId: mAgent.id, permission }),
      ),
    });
    await prisma.workspaceMemberDataScope.createMany({
      data: ["customers", "properties", "visits", "followups", "customerInteractions"].map(
        (resource) => ({ memberId: mAgent.id, resource, viewScope: "own", manageScope: "own" }),
      ),
    });

    const mPropOnly = await prisma.workspaceMember.create({
      data: { workspaceId: wsA.id, userId: uPropOnly.id, role: "agent", status: "active", permissionPreset: "custom" },
    });
    await prisma.workspaceMemberPermission.createMany({
      data: [{ memberId: mPropOnly.id, permission: "properties.view" }],
    });
    await prisma.workspaceMemberDataScope.createMany({
      data: [{ memberId: mPropOnly.id, resource: "properties", viewScope: "workspace", manageScope: "own" }],
    });

    const mOwnerB = await prisma.workspaceMember.create({
      data: { workspaceId: wsB.id, userId: uOwnerB.id, role: "owner", status: "active", permissionPreset: "full" },
    });

    // Seed Workspace A records (Owner vs Agent, plus secret notes/commission)
    const pOwner = await prisma.property.create({
      data: {
        workspaceId: wsA.id,
        agentId: mOwner.id,
        code: "IA-1",
        title: "آپارتمان اختصاصی مالک",
        dealType: "sale",
        propertyType: "apartment",
        status: "active",
        district: "سعادت‌آباد",
        area: 130,
        bedrooms: 3,
        price: 15000000000n,
        createdAt: new Date(Date.now() - 45 * 86400_000),
      },
    });
    const cOwner = await prisma.customer.create({
      data: {
        workspaceId: wsA.id,
        agentId: mOwner.id,
        name: "مشتری خصوصی مالک",
        phone: "09127770001",
        phoneNormalized: "09127770001",
        priority: "high",
        requirements: {
          create: [
            {
              isPrimary: true,
              dealType: "sale",
              propertyType: "apartment",
              budgetMax: 16000000000n,
              locations: ["سعادت‌آباد"],
              minArea: 100,
              minBedrooms: 2,
            },
          ],
        },
      },
    });
    const cAgent = await prisma.customer.create({
      data: {
        workspaceId: wsA.id,
        agentId: mAgent.id,
        name: "مشتری هم‌شماره مشاور",
        // Same normalized phone as Owner's customer!
        phone: "۰۹۱۲۷۷۷۰۰۰۱",
        phoneNormalized: "09127770001",
      },
    });
    await prisma.propertyVisit.create({
      data: {
        workspaceId: wsA.id,
        customerId: cOwner.id,
        agentId: mOwner.id,
        status: "completed",
        overallFeedback: "بازخورد عادی",
        privateNotes: "SECRET-INTEL-VISIT-NOTE",
        items: {
          create: [
            {
              propertyId: pOwner.id,
              interestLevel: "high",
              decision: "liked",
              privateNotes: "SECRET-INTEL-ITEM-NOTE",
            },
          ],
        },
      },
    });
    await prisma.propertyTransaction.create({
      data: {
        workspaceId: wsA.id,
        propertyId: pOwner.id,
        agentId: mOwner.id,
        dealType: "sale",
        status: "pending",
        transactionDate: new Date(Date.now() - 10 * 86400_000),
        finalPrice: 15000000000n,
        commissionAmount: 150000000n,
        notes: "SECRET-INTEL-TX-NOTE",
        parties: { create: [{ customerId: cOwner.id, role: "buyer", isPrimary: true }] },
      },
    });

    // Seed Workspace B record (must NEVER appear in Workspace A!)
    await prisma.customer.create({
      data: {
        workspaceId: wsB.id,
        agentId: mOwnerB.id,
        name: "مشتری فضای کاری ب",
        phone: "09128889999",
        phoneNormalized: "09128889999",
      },
    });

    // Service-level check: private notes / commission excluded even for Owner
    const ownerDash = await getIntelligenceDashboard({
      actor: { id: mOwner.id, workspaceId: wsA.id, role: "owner", status: "active", permissions: [], dataScopes: [] },
      db: prisma,
    });
    const ownerJson = JSON.stringify(ownerDash);
    assert.ok(!ownerJson.includes("SECRET-INTEL-VISIT-NOTE"));
    assert.ok(!ownerJson.includes("SECRET-INTEL-ITEM-NOTE"));
    assert.ok(!ownerJson.includes("SECRET-INTEL-TX-NOTE"));
    assert.ok(!ownerJson.includes("150000000"));
    assert.ok(!ownerJson.includes("مشتری فضای کاری ب"));
    assert.ok(ownerDash.dataQualityWarnings.some((w) => w.warningType === "duplicate_phone"));
    assert.ok(ownerDash.salesOpportunities.some((o) => o.type === "pending_transaction_attention"));

    // Start real Next.js server for HTTP checks
    serverProc = spawn("npx.cmd", ["next", "start", "-p", String(testPort)], {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: testDbUrl },
      shell: true,
      stdio: "pipe",
    });
    await waitForServer(baseUrl);

    // 1. Unauthenticated -> 401
    const unauth = await fetch(`${baseUrl}/api/intelligence`);
    assert.equal(unauth.status, 401);

    // 2. Invalid query param -> 400
    const ownerCookie = await makeSession(uOwner.id, wsA.id);
    const badDays = await fetch(`${baseUrl}/api/intelligence?days=999`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(badDays.status, 400);

    // 3. Manager without private permissions -> no secrets anywhere
    const mgrCookie = await makeSession(uMgr.id, wsA.id);
    const mgrRes = await fetch(`${baseUrl}/api/intelligence?days=30`, {
      headers: { Cookie: mgrCookie },
    });
    assert.equal(mgrRes.status, 200);
    const mgrText = await mgrRes.text();
    assert.ok(!mgrText.includes("SECRET-INTEL-"));
    assert.ok(!mgrText.includes("مشتری فضای کاری ب"));

    // 4. Own-scoped Agent -> NEVER sees Owner's customer, property, duplicate phone warning, or agent filter bypass
    const agentCookie = await makeSession(uAgent.id, wsA.id);
    const agentRes = await fetch(`${baseUrl}/api/intelligence?days=30&agentId=${mOwner.id}`, {
      headers: { Cookie: agentCookie },
    });
    assert.equal(agentRes.status, 200);
    const agentText = await agentRes.text();
    const agentJson = JSON.parse(agentText);
    assert.equal(agentJson.meta.canFilterAgents, false);
    assert.equal(agentJson.meta.appliedAgentFilter, null);
    assert.ok(!agentText.includes("مشتری خصوصی مالک"));
    assert.ok(!agentText.includes("آپارتمان اختصاصی مالک"));
    assert.ok(!agentText.includes("SECRET-INTEL-"));
    // Duplicate phone MUST NOT leak that Owner also has 09127770001!
    assert.ok(!agentJson.dataQualityWarnings.some((w) => w.warningType === "duplicate_phone"));
    assert.ok(agentJson.priorityCustomers.some((c) => c.customerId === cAgent.id));

    // 5. Property-only user -> NO customer details or matching counts leaked!
    const propOnlyCookie = await makeSession(uPropOnly.id, wsA.id);
    const propOnlyRes = await fetch(`${baseUrl}/api/intelligence`, {
      headers: { Cookie: propOnlyCookie },
    });
    assert.equal(propOnlyRes.status, 200);
    const propOnlyText = await propOnlyRes.text();
    const propOnlyJson = JSON.parse(propOnlyText);
    assert.equal(propOnlyJson.overview.priorityCustomersHigh, null);
    assert.equal(propOnlyJson.overview.matchingOpportunities, null);
    assert.equal(propOnlyJson.matchingOpportunities.length, 0);
    assert.ok(!propOnlyText.includes("مشتری خصوصی مالک"));
    assert.ok(!propOnlyText.includes("09127770001"));
    assert.equal(propOnlyJson.staleProperties.length, 1);
    assert.equal(propOnlyJson.staleProperties[0].matchCount, null);
  } finally {
    if (serverProc?.pid) {
      if (process.platform === "win32") {
        try {
          execFileSync("taskkill", ["/PID", String(serverProc.pid), "/T", "/F"], { stdio: "ignore" });
        } catch {
          // already exited
        }
      } else if (!serverProc.killed) {
        serverProc.kill("SIGTERM");
      }
      serverProc.stdout?.destroy();
      serverProc.stderr?.destroy();
      serverProc.unref?.();
    }
    if (prisma) await prisma.$disconnect().catch(() => {});
    await adminPrisma
      .$executeRawUnsafe(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${tempDbName}' AND pid <> pg_backend_pid()`,
      )
      .catch(() => {});
    await adminPrisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${tempDbName}"`).catch(() => {});
    await adminPrisma.$disconnect().catch(() => {});
  }
});
