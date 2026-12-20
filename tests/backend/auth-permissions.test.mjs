import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ALL_PERMISSION_KEYS,
  DATA_SCOPE_RESOURCES,
  buildScopeWhere,
  expandPreset,
  getEffectiveScope,
  hasPermission,
  resolveActorPermissions,
  resolveInviteGrant,
  validatePermissionGrant,
  validateScopeGrant,
} from "../../src/lib/auth/permissions.js";
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  isSessionExpired,
  normalizeEmail,
  verifyPassword,
} from "../../src/lib/auth/crypto.js";

test("Authentication: password hashing and opaque token hashing", async () => {
  const hash = await hashPassword("StrongPass!123");
  assert.notEqual(hash, "StrongPass!123");
  assert.equal(await verifyPassword("StrongPass!123", hash), true);
  assert.equal(await verifyPassword("WrongPass", hash), false);

  const rawToken = generateOpaqueToken(32);
  const hashed = hashToken(rawToken);
  assert.equal(hashed.length, 64);
  assert.notEqual(hashed, rawToken);
  assert.equal(normalizeEmail("  User@Example.COM "), "user@example.com");
});

test("Session expiration: detects expired vs active sessions", () => {
  const now = new Date("2026-12-17T12:00:00Z");
  assert.equal(isSessionExpired(new Date("2026-12-17T11:59:59Z"), now), true);
  assert.equal(isSessionExpired(new Date("2026-12-17T12:00:00Z"), now), true);
  assert.equal(isSessionExpired(new Date("2026-12-17T12:05:00Z"), now), false);
  assert.equal(isSessionExpired(null, now), true);
});

test("Permission catalog and presets: 38 keys and deterministic expansion", () => {
  assert.equal(ALL_PERMISSION_KEYS.length, 38);
  assert.equal(DATA_SCOPE_RESOURCES.length, 7);

  const full = expandPreset("full");
  assert.equal(full.permissions.includes("workspace.edit"), false);
  assert.equal(full.permissions.length, 37);
  assert.equal(full.scopes.reports.manageScope, null);

  const standard = expandPreset("standard");
  assert.equal(standard.scopes.properties.viewScope, "workspace");
  assert.equal(standard.scopes.properties.manageScope, "own");

  const restricted = expandPreset("restricted");
  assert.equal(restricted.scopes.properties.viewScope, "own");
  assert.equal(restricted.scopes.properties.manageScope, "own");
});

test("Roles: owner has implicit full access; manager and agent have zero implicit permissions", () => {
  const owner = { id: "m-1", workspaceId: "ws-1", role: "owner", status: "active" };
  assert.equal(resolveActorPermissions(owner).size, 38);
  assert.equal(hasPermission(owner, "workspace.edit"), true);
  assert.equal(getEffectiveScope(owner, "properties").manageScope, "workspace");

  const bareManager = {
    id: "m-2",
    workspaceId: "ws-1",
    role: "manager",
    status: "active",
    permissions: [],
    dataScopes: [],
  };
  assert.equal(resolveActorPermissions(bareManager).size, 0);
  assert.equal(hasPermission(bareManager, "properties.view"), false);
  assert.equal(getEffectiveScope(bareManager, "properties").viewScope, "own");
});

test("Data Scope filters: workspace isolation and own vs workspace ownership", () => {
  const agent = {
    id: "m-agent",
    workspaceId: "ws-1",
    role: "agent",
    status: "active",
    dataScopes: [
      { resource: "properties", viewScope: "workspace", manageScope: "own" },
      { resource: "customers", viewScope: "own", manageScope: "own" },
      { resource: "customerInteractions", viewScope: "workspace", manageScope: "own" },
      { resource: "followups", viewScope: "own", manageScope: "own" },
      { resource: "reports", viewScope: "own", manageScope: null },
    ],
  };

  assert.deepEqual(buildScopeWhere(agent, "properties", "view"), { workspaceId: "ws-1" });
  assert.deepEqual(buildScopeWhere(agent, "properties", "manage"), {
    workspaceId: "ws-1",
    agentId: "m-agent",
  });
  assert.deepEqual(buildScopeWhere(agent, "customerInteractions", "manage"), {
    workspaceId: "ws-1",
    actorId: "m-agent",
  });
  assert.deepEqual(buildScopeWhere(agent, "followups", "view"), {
    workspaceId: "ws-1",
    assigneeId: "m-agent",
  });
});

test("CustomerInteraction permissions: independent from customers.edit", () => {
  const agent = {
    id: "m-agent",
    workspaceId: "ws-1",
    role: "agent",
    status: "active",
    permissions: ["customers.view", "customers.interactions.create"],
    dataScopes: [
      { resource: "customers", viewScope: "workspace", manageScope: "own" },
      { resource: "customerInteractions", viewScope: "workspace", manageScope: "own" },
    ],
  };

  assert.equal(hasPermission(agent, "customers.interactions.create"), true);
  assert.equal(hasPermission(agent, "customers.edit"), false);
  assert.equal(hasPermission(agent, "customers.interactions.edit"), false);
});

test("Anti-escalation, owner protection, and cross-workspace isolation", () => {
  const manager = {
    id: "m-mgr",
    workspaceId: "ws-1",
    role: "manager",
    status: "active",
    permissions: ["team.view", "team.edit", "team.permissions.manage", "properties.view"],
    dataScopes: [{ resource: "properties", viewScope: "workspace", manageScope: "own" }],
  };
  const owner = { id: "m-owner", workspaceId: "ws-1", role: "owner", status: "active" };
  const agent = { id: "m-agent", workspaceId: "ws-1", role: "agent", status: "active" };
  const otherWsMember = { id: "m-other", workspaceId: "ws-2", role: "agent", status: "active" };

  // Cannot modify owner
  assert.equal(
    validatePermissionGrant({
      actor: manager,
      targetMember: owner,
      requestedPreset: "restricted",
    }).ok,
    false,
  );

  // Manager cannot modify own permissions
  assert.equal(
    validatePermissionGrant({
      actor: manager,
      targetMember: manager,
      requestedPreset: "full",
    }).ok,
    false,
  );

  // Cross-workspace rejected
  assert.equal(
    validatePermissionGrant({
      actor: manager,
      targetMember: otherWsMember,
      requestedPreset: "restricted",
    }).status,
    404,
  );

  // Manager cannot grant unheld permission
  assert.equal(
    validatePermissionGrant({
      actor: manager,
      targetMember: agent,
      requestedPreset: "custom",
      requestedPermissions: ["properties.delete"],
    }).ok,
    false,
  );

  // Manager cannot grant broader manageScope than own
  assert.equal(
    validateScopeGrant({
      actor: manager,
      targetMember: agent,
      requestedScopes: [{ resource: "properties", viewScope: "workspace", manageScope: "workspace" }],
    }).ok,
    false,
  );

  // Reports cannot have manageScope
  assert.equal(
    validateScopeGrant({
      actor: owner,
      targetMember: agent,
      requestedScopes: [{ resource: "reports", viewScope: "workspace", manageScope: "own" }],
    }).ok,
    false,
  );
});

test("Invitation lifecycle: intersection for inviter without team.permissions.manage", () => {
  const inviterWithoutPermManage = {
    id: "m-mgr",
    workspaceId: "ws-1",
    role: "manager",
    status: "active",
    permissions: ["team.invite", "properties.view", "customers.view"],
    dataScopes: [
      { resource: "properties", viewScope: "own", manageScope: "own" },
      { resource: "customers", viewScope: "own", manageScope: "own" },
    ],
  };

  // Cannot pass custom permissions
  const rejectedCustom = resolveInviteGrant({
    actor: inviterWithoutPermManage,
    requestedRole: "agent",
    requestedPermissions: ["properties.view"],
  });
  assert.equal(rejectedCustom.ok, false);

  // Cannot invite owner
  const rejectedOwner = resolveInviteGrant({
    actor: inviterWithoutPermManage,
    requestedRole: "owner",
  });
  assert.equal(rejectedOwner.ok, false);

  // Preset is intersected with inviter's permissions & scopes
  const intersected = resolveInviteGrant({
    actor: inviterWithoutPermManage,
    requestedRole: "agent",
    requestedPreset: "standard",
  });
  assert.equal(intersected.ok, true);
  assert.deepEqual(intersected.permissions, ["properties.view", "customers.view"]);
  assert.equal(intersected.scopes.properties.viewScope, "own");
});

test("Referential integrity: Prisma schema & migration enforce composite FKs and active user check", () => {
  const schemaPath = path.resolve(process.cwd(), "prisma/schema.prisma");
  const migrationPath = path.resolve(process.cwd(), "prisma/migrations/0001_init/migration.sql");
  const schema = fs.readFileSync(schemaPath, "utf8");
  const migration = fs.readFileSync(migrationPath, "utf8");

  assert.match(schema, /@@unique\(\[workspaceId, id\]\)/);
  assert.match(schema, /fields: \[workspaceId, propertyId\], references: \[workspaceId, id\]/);
  assert.match(schema, /fields: \[workspaceId, customerId\], references: \[workspaceId, id\]/);
  assert.match(migration, /member_active_requires_user/);
});
