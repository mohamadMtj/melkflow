import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { generateOpaqueToken, hashToken } from "../../src/lib/auth/crypto.js";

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

async function waitForServer(baseUrl, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/login`, { redirect: "manual" });
      if (res.status === 200) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Next.js test server did not become ready at ${baseUrl}`);
}

function assertNoErrorLeak(rawText) {
  assert.doesNotMatch(rawText, /at\s+\w+\s+\([^)]+:\d+:\d+\)/);
  assert.doesNotMatch(rawText, /PrismaClientKnownRequestError|SELECT\s+"|INSERT\s+INTO/i);
  assert.doesNotMatch(rawText, /mf_session=/i);
}

test("Real HTTP security & authorization audit against isolated PostgreSQL + Next.js server", async () => {
  const baseUrlDb = readBaseDatabaseUrl();
  const tempDbName = `melkflow_test_http_${Date.now()}`;
  const testPort = 3198;
  const baseUrl = `http://127.0.0.1:${testPort}`;

  assert.match(tempDbName, /^melkflow_test_http_\d+$/);

  const adminUrl = buildDbUrlWithDbName(baseUrlDb, "postgres");
  const testDbUrl = buildDbUrlWithDbName(baseUrlDb, tempDbName);

  const adminPrisma = new PrismaClient({ datasources: { db: { url: adminUrl } } });
  let testPrisma = null;
  let serverProc = null;

  async function api(routePath, { method = "GET", cookie = null, body = undefined, rawBody = undefined } = {}) {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    let payload = rawBody;
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}${routePath}`, {
      method,
      headers,
      body: payload,
      redirect: "manual",
    });
    const text = await res.text();
    assertNoErrorLeak(text);
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, text, json };
  }

  async function createSessionCookie(userId, workspaceId, expiresAt = new Date(Date.now() + 3600_000)) {
    const rawToken = generateOpaqueToken(32);
    await testPrisma.session.create({
      data: {
        userId,
        tokenHash: hashToken(rawToken),
        activeWorkspaceId: workspaceId,
        expiresAt,
      },
    });
    return `mf_session=${rawToken}`;
  }

  async function createMemberWithPerms({ workspaceId, userId, role, status = "active", permissions = [], scopes = {} }) {
    const member = await testPrisma.workspaceMember.create({
      data: {
        workspaceId,
        userId,
        role,
        status,
        permissionPreset: role === "owner" ? "full" : "custom",
      },
    });
    if (permissions.length) {
      await testPrisma.workspaceMemberPermission.createMany({
        data: permissions.map((permission) => ({ memberId: member.id, permission })),
      });
    }
    const scopeEntries = Object.entries(scopes);
    if (scopeEntries.length) {
      await testPrisma.workspaceMemberDataScope.createMany({
        data: scopeEntries.map(([resource, s]) => ({
          memberId: member.id,
          resource,
          viewScope: s.viewScope,
          manageScope: s.manageScope ?? null,
        })),
      });
    }
    return member;
  }

  try {
    await adminPrisma.$executeRawUnsafe(`CREATE DATABASE "${tempDbName}"`);

    const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
    execFileSync(npxBin, ["prisma", "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: testDbUrl },
      stdio: "pipe",
      shell: process.platform === "win32",
    });

    testPrisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });

    // Start Next.js production server bound to isolated temp database ONLY
    const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
    serverProc = spawn(process.execPath, [nextBin, "start", "-p", String(testPort), "-H", "127.0.0.1"], {
      env: { ...process.env, DATABASE_URL: testDbUrl },
      stdio: "pipe",
    });

    await waitForServer(baseUrl);

    // Seed isolated workspaces and users
    const ws1 = await testPrisma.workspace.create({ data: { name: "آزمایش ۱" } });
    const ws2 = await testPrisma.workspace.create({ data: { name: "آزمایش ۲" } });

    const mkUser = (email, name) =>
      testPrisma.user.create({ data: { email, name, passwordHash: "unused-hash" } });

    const uOwner = await mkUser("owner@ws1.local", "مالک ۱");
    const uManager = await mkUser("manager@ws1.local", "مدیر ۱");
    const uAgentVisits = await mkUser("agent-visits@ws1.local", "مشاور بازدید");
    const uAgentRestricted = await mkUser("agent-restricted@ws1.local", "مشاور محدود");
    const uAgentTxEdit = await mkUser("agent-txedit@ws1.local", "مشاور ویرایش معامله");
    const uAgentRevOwn = await mkUser("agent-revown@ws1.local", "مشاور برگشت خودش");
    const uSuspended = await mkUser("suspended@ws1.local", "عضو معلق");
    const uOwnerWs2 = await mkUser("owner@ws2.local", "مالک ۲");

    const mOwner = await createMemberWithPerms({ workspaceId: ws1.id, userId: uOwner.id, role: "owner" });
    const mManager = await createMemberWithPerms({
      workspaceId: ws1.id,
      userId: uManager.id,
      role: "manager",
      permissions: [
        "properties.view",
        "properties.owners.view",
        "customers.view",
        "visits.view",
        "visits.private_notes.view",
        "transactions.view",
        "transactions.reverse",
      ],
      scopes: {
        properties: { viewScope: "workspace", manageScope: "workspace" },
        customers: { viewScope: "workspace", manageScope: "own" },
        visits: { viewScope: "workspace", manageScope: "own" },
        transactions: { viewScope: "workspace", manageScope: "workspace" },
      },
    });
    const mAgentVisits = await createMemberWithPerms({
      workspaceId: ws1.id,
      userId: uAgentVisits.id,
      role: "agent",
      permissions: [
        "properties.view",
        "properties.owners.view",
        "customers.view",
        "visits.view",
        "visits.edit",
        "transactions.view",
      ],
      scopes: {
        properties: { viewScope: "workspace", manageScope: "own" },
        customers: { viewScope: "own", manageScope: "own" },
        visits: { viewScope: "workspace", manageScope: "own" },
        transactions: { viewScope: "workspace", manageScope: "own" },
      },
    });
    await createMemberWithPerms({
      workspaceId: ws1.id,
      userId: uAgentRestricted.id,
      role: "agent",
      permissions: ["properties.view"],
      scopes: {
        properties: { viewScope: "workspace", manageScope: "own" },
      },
    });
    await createMemberWithPerms({
      workspaceId: ws1.id,
      userId: uAgentTxEdit.id,
      role: "agent",
      permissions: [
        "customers.view",
        "visits.view",
        "transactions.view",
        "transactions.edit",
      ],
      scopes: {
        customers: { viewScope: "workspace", manageScope: "own" },
        visits: { viewScope: "workspace", manageScope: "own" },
        transactions: { viewScope: "workspace", manageScope: "own" },
      },
    });
    await createMemberWithPerms({
      workspaceId: ws1.id,
      userId: uAgentRevOwn.id,
      role: "agent",
      permissions: ["transactions.view", "transactions.reverse"],
      scopes: {
        transactions: { viewScope: "own", manageScope: "own" },
        properties: { viewScope: "workspace", manageScope: "workspace" },
      },
    });
    await createMemberWithPerms({
      workspaceId: ws1.id,
      userId: uSuspended.id,
      role: "agent",
      status: "suspended",
      permissions: ["customers.view", "properties.view"],
    });
    const mOwnerWs2 = await createMemberWithPerms({ workspaceId: ws2.id, userId: uOwnerWs2.id, role: "owner" });

    // Cookies
    const cOwner = await createSessionCookie(uOwner.id, ws1.id);
    const cManager = await createSessionCookie(uManager.id, ws1.id);
    const cAgentVisits = await createSessionCookie(uAgentVisits.id, ws1.id);
    const cAgentRestricted = await createSessionCookie(uAgentRestricted.id, ws1.id);
    const cAgentTxEdit = await createSessionCookie(uAgentTxEdit.id, ws1.id);
    const cAgentRevOwn = await createSessionCookie(uAgentRevOwn.id, ws1.id);
    const cSuspended = await createSessionCookie(uSuspended.id, ws1.id);
    const cExpired = await createSessionCookie(uOwner.id, ws1.id, new Date(Date.now() - 60_000));
    const cOwnerWs2 = await createSessionCookie(uOwnerWs2.id, ws2.id);

    // Seed CRM entities in ws1 & ws2
    const prop1 = await testPrisma.property.create({
      data: {
        workspaceId: ws1.id,
        agentId: mOwner.id,
        code: "HT-101",
        title: "آپارتمان تست HTTP",
        dealType: "sale",
        propertyType: "apartment",
        district: "ونک",
        address: "نشانی محرمانه داخلی",
        area: 120,
        price: 15_000_000_000n,
      },
    });
    const propWs2 = await testPrisma.property.create({
      data: {
        workspaceId: ws2.id,
        agentId: mOwnerWs2.id,
        code: "HT-201",
        title: "ملک فضای کاری ۲",
        dealType: "sale",
        propertyType: "apartment",
        district: "جردن",
        area: 90,
        price: 9_000_000_000n,
      },
    });

    const custOwner = await testPrisma.customer.create({
      data: {
        workspaceId: ws1.id,
        agentId: mOwner.id,
        name: "خریدار مالک",
        phone: "09120001111",
        phoneNormalized: "09120001111",
        roles: { create: [{ role: "buyer", source: "inferred" }] },
      },
    });
    const custAgent = await testPrisma.customer.create({
      data: {
        workspaceId: ws1.id,
        agentId: mAgentVisits.id,
        name: "مشتری مشاور",
        phone: "09120002222",
        phoneNormalized: "09120002222",
        roles: { create: [{ role: "seller", source: "manual" }] },
      },
    });
    const custWs2 = await testPrisma.customer.create({
      data: {
        workspaceId: ws2.id,
        agentId: mOwnerWs2.id,
        name: "مشتری WS2",
        phone: "09120009999",
      },
    });

    // Ownership relationship (owner's private customer on prop1)
    const relRes = await api(`/api/properties/${prop1.id}/owners`, {
      method: "POST",
      cookie: cOwner,
      body: { customerId: custOwner.id, relationshipType: "legal_owner", notes: "یادداشت محرمانه مالک" },
    });
    assert.equal(relRes.status, 201);

    // Public share for privacy verification
    const shareRes = await api(`/api/properties/${prop1.id}/shares`, { method: "POST", cookie: cOwner, body: {} });
    assert.equal(shareRes.status, 201);
    const shareToken = shareRes.json.token;

    // Visit by owner on custOwner (contains both ordinary feedback & privateNotes)
    const visitRes = await api("/api/visits", {
      method: "POST",
      cookie: cOwner,
      body: {
        customerId: custOwner.id,
        status: "completed",
        overallFeedback: "بازخورد عادی بازدید",
        privateNotes: "استراتژی محرمانه فروش",
        items: [
          {
            propertyId: prop1.id,
            interestLevel: "high",
            decision: "liked",
            feedback: "نورگیری عالی",
            privateNotes: "کف قیمت مالک",
          },
        ],
      },
    });
    assert.equal(visitRes.status, 201);
    const visitId = visitRes.json.visit.id;
    const visitItemId = visitRes.json.visit.items[0].id;

    // Pending transaction then complete it
    const txRes = await api("/api/transactions", {
      method: "POST",
      cookie: cOwner,
      body: {
        propertyId: prop1.id,
        dealType: "sale",
        status: "pending",
        finalPrice: 14_500_000_000,
        commissionAmount: 200_000_000,
        notes: "یادداشت مالی محرمانه معامله",
        parties: [
          { customerId: custOwner.id, role: "buyer", isPrimary: true },
          { customerId: custAgent.id, role: "seller", isPrimary: true },
        ],
      },
    });
    assert.equal(txRes.status, 201);
    const txId = txRes.json.transaction.id;

    const completeTx = await api(`/api/transactions/${txId}`, {
      method: "PATCH",
      cookie: cOwner,
      body: { status: "completed" },
    });
    assert.equal(completeTx.status, 200);
    assert.equal(completeTx.json.transaction.status, "completed");

    // --- 4. Authentication tests ---
    for (const p of ["/api/customers", "/api/visits", "/api/transactions", `/api/properties/${prop1.id}/owners`]) {
      assert.equal((await api(p)).status, 401);
      assert.equal((await api(p, { cookie: "mf_session=invalid-token-123" })).status, 401);
      assert.equal((await api(p, { cookie: cExpired })).status, 401);
      assert.equal((await api(p, { cookie: cSuspended })).status, 403);
    }

    // --- 5. Permission & scope tests ---
    assert.equal((await api("/api/customers", { cookie: cAgentRestricted })).status, 403);
    assert.equal((await api(`/api/properties/${prop1.id}/owners`, { cookie: cAgentRestricted })).status, 403);
    assert.equal((await api("/api/visits", { cookie: cAgentRestricted })).status, 403);
    assert.equal((await api("/api/transactions", { cookie: cAgentRestricted })).status, 403);

    // Owner relationship contact isolation (agentVisits has customers.viewScope=own)
    const ownersAsAgent = await api(`/api/properties/${prop1.id}/owners`, { cookie: cAgentVisits });
    assert.equal(ownersAsAgent.status, 200);
    assert.equal(ownersAsAgent.json.items[0].customer.name, undefined);
    assert.equal(ownersAsAgent.json.items[0].customer.phone, undefined);
    assert.equal(ownersAsAgent.json.items[0].notes, undefined);

    // Owner sees full relationship info
    const ownersAsOwner = await api(`/api/properties/${prop1.id}/owners`, { cookie: cOwner });
    assert.equal(ownersAsOwner.json.items[0].customer.phone, "09120001111");

    // Cross-workspace isolation
    assert.equal((await api(`/api/customers/${custOwner.id}`, { cookie: cOwnerWs2 })).status, 404);
    assert.equal((await api(`/api/customers/${custOwner.id}/timeline`, { cookie: cOwnerWs2 })).status, 404);
    assert.equal((await api(`/api/properties/${prop1.id}/owners`, { cookie: cOwnerWs2 })).status, 404);
    assert.equal((await api(`/api/visits/${visitId}`, { cookie: cOwnerWs2 })).status, 404);
    assert.equal((await api(`/api/transactions/${txId}`, { cookie: cOwnerWs2 })).status, 404);
    assert.ok(propWs2.id && custWs2.id);

    // --- 6. Private-data leakage tests across endpoints ---
    // Visits: agent with visits.view + visits.edit (NO visits.private_notes.view)
    const visitAsAgent = await api(`/api/visits/${visitId}`, { cookie: cAgentVisits });
    assert.equal(visitAsAgent.status, 200);
    assert.equal(visitAsAgent.json.visit.overallFeedback, "بازخورد عادی بازدید");
    assert.equal(visitAsAgent.json.visit.privateNotes, undefined);
    assert.equal(visitAsAgent.json.visit.items[0].feedback, "نورگیری عالی");
    assert.equal(visitAsAgent.json.visit.items[0].privateNotes, undefined);

    // Manager WITH visits.private_notes.view sees privateNotes, NOT tx commission/notes
    const visitAsManager = await api(`/api/visits/${visitId}`, { cookie: cManager });
    assert.equal(visitAsManager.json.visit.privateNotes, "استراتژی محرمانه فروش");
    const txAsManager = await api(`/api/transactions/${txId}`, { cookie: cManager });
    assert.equal(txAsManager.status, 200);
    assert.equal(txAsManager.json.transaction.commissionAmount, undefined);
    assert.equal(txAsManager.json.transaction.notes, undefined);

    // Agent with transactions.edit ONLY does NOT see commissionAmount or confidential notes
    const txAsTxEdit = await api(`/api/transactions/${txId}`, { cookie: cAgentTxEdit });
    assert.equal(txAsTxEdit.status, 200);
    assert.equal(txAsTxEdit.json.transaction.commissionAmount, undefined);
    assert.equal(txAsTxEdit.json.transaction.notes, undefined);

    // Agent with customers.viewScope=own sees custAgent's phone, NOT custOwner's phone on transaction
    const txAsAgentVisits = await api(`/api/transactions/${txId}`, { cookie: cAgentVisits });
    const buyerParty = txAsAgentVisits.json.transaction.parties.find((p) => p.role === "buyer");
    const sellerParty = txAsAgentVisits.json.transaction.parties.find((p) => p.role === "seller");
    assert.equal(buyerParty.customer.phone, undefined);
    assert.equal(sellerParty.customer.phone, "09120002222");

    // Profile & timeline private data isolation
    const profileAsTxEdit = await api(`/api/customers/${custOwner.id}?includeProfile=true`, { cookie: cAgentTxEdit });
    assert.equal(profileAsTxEdit.status, 200);
    assert.equal(profileAsTxEdit.json.profile.visits[0].privateNotes, undefined);
    assert.equal(profileAsTxEdit.json.profile.allTransactions[0].commissionAmount, undefined);
    assert.equal(profileAsTxEdit.json.profile.allTransactions[0].notes, undefined);

    const timelineAsTxEdit = await api(`/api/customers/${custOwner.id}/timeline`, { cookie: cAgentTxEdit });
    assert.equal(timelineAsTxEdit.status, 200);
    const tlTx = timelineAsTxEdit.json.items.find((e) => e.sourceType === "transaction");
    assert.equal(tlTx.note, "");

    // Public share privacy check
    const pubShare = await api(`/api/public/shares/${shareToken}`);
    assert.equal(pubShare.status, 200);
    assert.doesNotMatch(pubShare.text, /09120001111|نشانی محرمانه|استراتژی محرمانه|یادداشت مالی/);

    // --- 7. Business rules & error responses ---
    // Inferred role provenance preserved
    const rolePatch = await api(`/api/customers/${custOwner.id}/roles`, {
      method: "PATCH",
      cookie: cOwner,
      body: { roles: ["buyer", "seller"] },
    });
    assert.equal(rolePatch.status, 200);
    assert.equal(rolePatch.json.roles.find((r) => r.role === "buyer").source, "inferred");
    assert.equal(rolePatch.json.roles.find((r) => r.role === "seller").source, "manual");

    // Completed transaction locked
    assert.equal(
      (await api(`/api/transactions/${txId}`, { method: "PATCH", cookie: cOwner, body: { finalPrice: 1 } })).status,
      409,
    );
    assert.equal((await api(`/api/transactions/${txId}`, { method: "DELETE", cookie: cOwner })).status, 409);

    // Reverse permissions & validation
    assert.equal(
      (await api(`/api/transactions/${txId}/reverse`, { method: "POST", cookie: cAgentTxEdit, body: { reason: "تست غیرمجاز" } })).status,
      403,
    );
    assert.equal(
      (await api(`/api/transactions/${txId}/reverse`, { method: "POST", cookie: cAgentRevOwn, body: { reason: "خارج از اسکوپ" } })).status,
      404,
    );
    assert.equal(
      (await api(`/api/transactions/${txId}/reverse`, { method: "POST", cookie: cOwner, body: { reason: "کم" } })).status,
      400,
    );
    const revOk = await api(`/api/transactions/${txId}/reverse`, {
      method: "POST",
      cookie: cManager,
      body: { reason: "فسخ رسمی توسط مدیر مجاز", revertPropertyStatus: true },
    });
    assert.equal(revOk.status, 200);
    assert.equal(revOk.json.transaction.status, "cancelled");
    const propAfterRev = await testPrisma.property.findUnique({ where: { id: prop1.id } });
    assert.equal(propAfterRev.status, "active");

    // Cancelled visit lifecycle
    const cancelVisitRes = await api(`/api/visits/${visitId}`, { method: "DELETE", cookie: cOwner });
    assert.equal(cancelVisitRes.status, 200);
    assert.ok(cancelVisitRes.json.visit.cancelledAt);
    assert.equal(
      (await api(`/api/visits/${visitId}`, { method: "PATCH", cookie: cOwner, body: { status: "completed" } })).status,
      409,
    );
    assert.equal(
      (await api(`/api/visits/${visitId}/reopen`, { method: "POST", cookie: cAgentRestricted, body: { reason: "دلیل معتبر" } })).status,
      403,
    );
    assert.equal(
      (await api(`/api/visits/${visitId}/reopen`, { method: "POST", cookie: cOwner, body: { reason: "کم" } })).status,
      400,
    );
    const reopenOk = await api(`/api/visits/${visitId}/reopen`, {
      method: "POST",
      cookie: cOwner,
      body: { reason: "هماهنگی مجدد با مشتری" },
    });
    assert.equal(reopenOk.status, 200);

    // List endpoints private-data check
    const visitsListAsAgent = await api("/api/visits", { cookie: cAgentVisits });
    assert.equal(visitsListAsAgent.status, 200);
    assert.equal(visitsListAsAgent.json.items[0].privateNotes, undefined);

    const txListAsTxEdit = await api("/api/transactions", { cookie: cAgentTxEdit });
    assert.equal(txListAsTxEdit.status, 200);
    assert.equal(txListAsTxEdit.json.items[0].commissionAmount, undefined);
    assert.equal(txListAsTxEdit.json.items[0].notes, undefined);

    // Duplicate phone check + extra phones + multi-requirements HTTP lifecycle
    const dupCheck = await api("/api/customers/check-duplicate?phone=۰۹۱۲۰۰۰۱۱۱۱", { cookie: cOwner });
    assert.equal(dupCheck.status, 200);
    assert.equal(dupCheck.json.matches.length, 1);

    const phoneAdd = await api(`/api/customers/${custOwner.id}/phones`, {
      method: "POST",
      cookie: cOwner,
      body: { phone: "۰۹۳۵۹۹۹۸۸۷۷", label: "همراه دوم" },
    });
    assert.equal(phoneAdd.status, 201);
    assert.equal(phoneAdd.json.phone.phoneNormalized, "09359998877");
    assert.equal(
      (await api(`/api/customers/${custOwner.id}/phones/${phoneAdd.json.phone.id}`, { method: "DELETE", cookie: cOwner })).status,
      200,
    );

    const reqAdd = await api(`/api/customers/${custOwner.id}/requirements`, {
      method: "POST",
      cookie: cOwner,
      body: { dealType: "rent", propertyType: "apartment", title: "اجاره دوم", isPrimary: true },
    });
    assert.equal(reqAdd.status, 201);
    const reqPatch = await api(`/api/customers/${custOwner.id}/requirements/${reqAdd.json.requirement.id}`, {
      method: "PATCH",
      cookie: cOwner,
      body: { title: "اجاره ویرایش‌شده" },
    });
    assert.equal(reqPatch.status, 200);
    assert.equal(
      (await api(`/api/customers/${custOwner.id}/requirements/${reqAdd.json.requirement.id}`, { method: "DELETE", cookie: cOwner })).status,
      200,
    );

    // Soft-end property owner relationship via DELETE (history preserved)
    const endRelRes = await api(`/api/properties/${prop1.id}/owners/${relRes.json.relationship.id}`, {
      method: "DELETE",
      cookie: cOwner,
    });
    assert.equal(endRelRes.status, 200);
    assert.ok(endRelRes.json.relationship.endedAt);

    // Follow-up invalid visitItemId (wrong customer) on POST & PATCH
    assert.equal(
      (
        await api("/api/follow-ups", {
          method: "POST",
          cookie: cOwner,
          body: { customerId: custAgent.id, visitItemId, title: "تست اشتباه", dueDate: "2026-12-25" },
        })
      ).status,
      400,
    );
    const validFu = await api("/api/follow-ups", {
      method: "POST",
      cookie: cOwner,
      body: { customerId: custOwner.id, visitItemId, title: "پیگیری واقعی", dueDate: "2026-12-25" },
    });
    assert.equal(validFu.status, 201);
    const badPatchFu = await api(`/api/follow-ups/${validFu.json.followup.id}`, {
      method: "PATCH",
      cookie: cOwner,
      body: { propertyId: propWs2.id },
    });
    assert.equal(badPatchFu.status, 400);

    // Restricted agent cannot write phones, roles, requirements, or owners
    assert.equal(
      (await api(`/api/customers/${custOwner.id}/roles`, { method: "PATCH", cookie: cAgentRestricted, body: { roles: ["seller"] } })).status,
      403,
    );
    assert.equal(
      (await api(`/api/customers/${custOwner.id}/phones`, { method: "POST", cookie: cAgentRestricted, body: { phone: "09123334444" } })).status,
      403,
    );
    assert.equal(
      (await api(`/api/customers/${custOwner.id}/requirements`, { method: "POST", cookie: cAgentRestricted, body: { dealType: "sale", propertyType: "land" } })).status,
      403,
    );
    assert.equal(
      (await api(`/api/properties/${prop1.id}/owners`, { method: "POST", cookie: cAgentRestricted, body: { customerId: custAgent.id, relationshipType: "seller" } })).status,
      403,
    );

    // Invalid JSON -> 400
    assert.equal(
      (await api("/api/visits", { method: "POST", cookie: cOwner, rawBody: "{bad-json" })).status,
      400,
    );
  } finally {
    if (serverProc && !serverProc.killed) {
      serverProc.kill("SIGTERM");
    }
    if (testPrisma) await testPrisma.$disconnect();
    if (tempDbName.startsWith("melkflow_test_http_")) {
      await adminPrisma.$executeRawUnsafe(`
        SELECT pg_terminate_backend(pid)
        FROM pg_stat_activity
        WHERE datname = '${tempDbName}' AND pid <> pg_backend_pid()
      `);
      await adminPrisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${tempDbName}"`);
    }
    await adminPrisma.$disconnect();
  }
});
