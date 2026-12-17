import test from "node:test";
import assert from "node:assert/strict";
import { hashToken } from "../../src/lib/auth/crypto.js";
import {
  buildScopeWhere,
  hasPermission,
  resolveInviteGrant,
  validatePermissionGrant,
  validateScopeGrant,
} from "../../src/lib/auth/permissions.js";
import { consumeRateLimit } from "../../src/lib/auth/rate-limit.js";
import {
  acceptWorkspaceInvite,
  inviteWorkspaceMember,
  resendWorkspaceInvite,
  revokeWorkspaceInvite,
} from "../../src/lib/services/workspace-service.js";

function createInMemoryInviteDb() {
  const members = new Map();
  const users = new Map();
  const activities = [];
  let seq = 1;

  const tx = {
    user: {
      findUnique: async ({ where }) => {
        if (where?.email) {
          return [...users.values()].find((u) => u.email === where.email) || null;
        }
        return null;
      },
      create: async ({ data }) => {
        const user = { id: `u-${seq++}`, ...data };
        users.set(user.id, user);
        return user;
      },
    },
    workspaceMember: {
      findFirst: async ({ where }) => {
        for (const m of members.values()) {
          if (where?.workspaceId && m.workspaceId !== where.workspaceId) continue;
          if (where?.user?.email) {
            const u = users.get(m.userId);
            if (!u || u.email !== where.user.email) continue;
          }
          return m;
        }
        return null;
      },
      findUnique: async ({ where }) => {
        if (where?.id) return members.get(where.id) || null;
        if (where?.inviteTokenHash) {
          return (
            [...members.values()].find((m) => m.inviteTokenHash === where.inviteTokenHash) || null
          );
        }
        if (where?.workspaceId_invitedEmail) {
          return (
            [...members.values()].find(
              (m) =>
                m.workspaceId === where.workspaceId_invitedEmail.workspaceId &&
                m.invitedEmail === where.workspaceId_invitedEmail.invitedEmail,
            ) || null
          );
        }
        if (where?.workspaceId_userId) {
          return (
            [...members.values()].find(
              (m) =>
                m.workspaceId === where.workspaceId_userId.workspaceId &&
                m.userId === where.workspaceId_userId.userId,
            ) || null
          );
        }
        return null;
      },
      create: async ({ data }) => {
        const m = {
          id: `m-${seq++}`,
          ...data,
          workspace: { id: data.workspaceId, name: "MelkFlow" },
          permissions: [],
          dataScopes: [],
        };
        members.set(m.id, m);
        return m;
      },
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const m of members.values()) {
          if (where.id && m.id !== where.id) continue;
          if (where.workspaceId && m.workspaceId !== where.workspaceId) continue;
          if (where.status && m.status !== where.status) continue;
          if (where.inviteTokenHash && m.inviteTokenHash !== where.inviteTokenHash) continue;
          if (where.inviteRevokedAt === null && m.inviteRevokedAt !== null) continue;
          if (where.inviteExpiresAt?.gt && (!m.inviteExpiresAt || m.inviteExpiresAt <= where.inviteExpiresAt.gt)) {
            continue;
          }
          Object.assign(m, data);
          count += 1;
        }
        return { count };
      },
    },
    workspaceMemberPermission: {
      deleteMany: async () => ({ count: 0 }),
      createMany: async () => ({ count: 0 }),
    },
    workspaceMemberDataScope: {
      deleteMany: async () => ({ count: 0 }),
      createMany: async () => ({ count: 0 }),
    },
    activityLog: {
      create: async ({ data }) => {
        activities.push(data);
        return data;
      },
    },
  };

  return {
    members,
    users,
    activities,
    workspaceMember: tx.workspaceMember,
    user: tx.user,
    $transaction: async (fn) => fn(tx),
  };
}

test("Team & Invite Flow: create, one-time token, no raw token stored, resend invalidates old token, revoke blocks acceptance", async () => {
  const db = createInMemoryInviteDb();
  const owner = { id: "m-owner", workspaceId: "ws-1", role: "owner", status: "active" };

  // 1. Create valid invite
  const created = await inviteWorkspaceMember({
    actor: owner,
    email: "agent1@example.com",
    role: "agent",
    preset: "standard",
    db,
  });
  assert.equal(created.ok, true);
  assert.ok(created.rawToken);

  const storedMember = db.members.get(created.member.id);
  assert.equal(storedMember.inviteTokenHash, hashToken(created.rawToken));
  assert.notEqual(storedMember.inviteTokenHash, created.rawToken);
  assert.equal(JSON.stringify(db.activities).includes(created.rawToken), false);

  // 2. Resend rotates token and invalidates old token
  const resent = await resendWorkspaceInvite({
    actor: owner,
    targetMemberId: created.member.id,
    db,
  });
  assert.equal(resent.ok, true);
  assert.notEqual(resent.rawToken, created.rawToken);

  const oldTokenAttempt = await acceptWorkspaceInvite({
    rawToken: created.rawToken,
    name: "مشاور یک",
    password: "Password123!",
    db,
  });
  assert.equal(oldTokenAttempt.ok, false);

  // 3. Revoke blocks acceptance even with latest token
  const revoked = await revokeWorkspaceInvite({
    actor: owner,
    targetMemberId: created.member.id,
    db,
  });
  assert.equal(revoked.ok, true);

  const revokedAttempt = await acceptWorkspaceInvite({
    rawToken: resent.rawToken,
    name: "مشاور یک",
    password: "Password123!",
    db,
  });
  assert.equal(revokedAttempt.ok, false);
  assert.equal(revokedAttempt.code, "INVALID_OR_EXPIRED_INVITE");
});

test("Team & Invite Flow: new user & existing user acceptance without duplicate membership", async () => {
  const db = createInMemoryInviteDb();
  const owner = { id: "m-owner", workspaceId: "ws-1", role: "owner", status: "active" };

  const invite1 = await inviteWorkspaceMember({
    actor: owner,
    email: "new.agent@example.com",
    role: "agent",
    preset: "restricted",
    db,
  });
  assert.equal(invite1.ok, true);

  // New user accepts
  const acceptedNew = await acceptWorkspaceInvite({
    rawToken: invite1.rawToken,
    name: "مشاور جدید",
    password: "StrongPassword123!",
    db,
  });
  assert.equal(acceptedNew.ok, true);
  assert.equal(acceptedNew.isNewUser, true);
  assert.equal(acceptedNew.member.status, "active");

  // Duplicate invite to same workspace rejected
  const dupInvite = await inviteWorkspaceMember({
    actor: owner,
    email: "NEW.AGENT@example.com",
    role: "agent",
    db,
  });
  assert.equal(dupInvite.ok, false);
  assert.equal(dupInvite.status, 409);

  // Invite same existing user to a SECOND workspace
  const ownerWs2 = { id: "m-owner-2", workspaceId: "ws-2", role: "owner", status: "active" };
  const invite2 = await inviteWorkspaceMember({
    actor: ownerWs2,
    email: "new.agent@example.com",
    role: "manager",
    preset: "standard",
    db,
  });
  assert.equal(invite2.ok, true);

  const acceptedExisting = await acceptWorkspaceInvite({
    rawToken: invite2.rawToken,
    authenticatedUser: acceptedNew.user,
    db,
  });
  assert.equal(acceptedExisting.ok, true);
  assert.equal(acceptedExisting.isNewUser, false);
  assert.equal(acceptedExisting.member.workspaceId, "ws-2");
  assert.equal(db.users.size, 1);
});

test("Team & Invite Flow: permission anti-escalation, self-modification block, scope independence, and rate limiting", async () => {
  const manager = {
    id: "m-mgr",
    workspaceId: "ws-1",
    role: "manager",
    status: "active",
    permissions: ["team.view", "team.invite", "team.permissions.manage", "properties.view"],
    dataScopes: [{ resource: "properties", viewScope: "own", manageScope: "own" }],
  };
  const target = { id: "m-target", workspaceId: "ws-1", role: "agent", status: "active" };
  const otherWs = { id: "m-other", workspaceId: "ws-2", role: "agent", status: "active" };

  // Manager cannot grant permissions they do not possess
  assert.equal(
    resolveInviteGrant({
      actor: manager,
      requestedRole: "agent",
      requestedPermissions: ["properties.delete"],
    }).ok,
    false,
  );

  // Manager cannot modify own permissions or scopes
  assert.equal(
    validatePermissionGrant({ actor: manager, targetMember: manager, requestedPreset: "full" }).ok,
    false,
  );
  assert.equal(
    validateScopeGrant({
      actor: manager,
      targetMember: manager,
      requestedScopes: [{ resource: "properties", viewScope: "workspace", manageScope: "own" }],
    }).ok,
    false,
  );

  // Cross-workspace isolation
  assert.equal(
    validatePermissionGrant({
      actor: manager,
      targetMember: otherWs,
      requestedPreset: "restricted",
    }).status,
    404,
  );

  // Scope alone does not grant CRUD permission
  const scopeOnlyAgent = {
    id: "m-scope",
    workspaceId: "ws-1",
    role: "agent",
    status: "active",
    permissions: ["properties.view"],
    dataScopes: [{ resource: "properties", viewScope: "workspace", manageScope: "workspace" }],
  };
  assert.deepEqual(buildScopeWhere(scopeOnlyAgent, "properties", "manage"), { workspaceId: "ws-1" });
  assert.equal(hasPermission(scopeOnlyAgent, "properties.edit"), false);
  assert.equal(hasPermission(target, "team.view"), false);

  // Rate limiting on team_invite / accept_invite
  const buckets = new Map();
  const store = {
    consume: async ({ key, now, nextReset }) => {
      const cur = buckets.get(key);
      if (!cur || cur.resetAt <= now) {
        const next = { count: 1, resetAt: nextReset };
        buckets.set(key, next);
        return { ...next };
      }
      cur.count += 1;
      return { ...cur };
    },
  };
  const r1 = await consumeRateLimit({ scope: "team_invite", ip: "direct", identifier: "ws-1:m-1", max: 1, store });
  const r2 = await consumeRateLimit({ scope: "team_invite", ip: "direct", identifier: "ws-1:m-1", max: 1, store });
  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, false);
});
