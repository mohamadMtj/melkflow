import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { hashToken } from "../../src/lib/auth/crypto.js";
import {
  cleanupExpiredRateLimitBuckets,
  consumeRateLimit,
  enforceLoginRateLimit,
  getClientIp,
} from "../../src/lib/auth/rate-limit.js";
import {
  acceptWorkspaceInvite,
  inviteWorkspaceMember,
} from "../../src/lib/services/workspace-service.js";

function createMockInviteDb({
  candidate,
  existingUser = null,
  existingMembership = null,
  claimCountSequence = [1],
  existingByInviteEmail = null,
}) {
  let claimCall = 0;
  let deletedMember = false;
  let updatedMemberId = null;

  const tx = {
    user: {
      create: async ({ data }) => ({ id: "u-new", ...data }),
    },
    workspaceMember: {
      findFirst: async () => null,
      findUnique: async ({ where }) => {
        if (where?.workspaceId_userId) return existingMembership;
        if (where?.workspaceId_invitedEmail) return existingByInviteEmail;
        if (where?.id) {
          return {
            id: where.id,
            workspaceId: candidate?.workspaceId || "ws-1",
            role: "agent",
            status: "active",
            permissionPreset: "restricted",
            workspace: { id: "ws-1", name: "تست" },
            permissions: [],
            dataScopes: [],
          };
        }
        return null;
      },
      delete: async () => {
        deletedMember = true;
      },
      updateMany: async ({ where }) => {
        if (where?.id && where?.status === "invited" && !where?.inviteTokenHash) {
          updatedMemberId = where.id;
          return { count: 1 };
        }
        const count = claimCall < claimCountSequence.length ? claimCountSequence[claimCall] : 0;
        claimCall += 1;
        return { count };
      },
      create: async ({ data }) => ({ id: "m-created", ...data }),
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
      create: async ({ data }) => ({ id: "a-1", ...data }),
    },
  };

  return {
    get deletedMember() {
      return deletedMember;
    },
    get updatedMemberId() {
      return updatedMemberId;
    },
    workspaceMember: {
      findUnique: async ({ where }) => {
        if (where?.inviteTokenHash && candidate && candidate.inviteTokenHash === where.inviteTokenHash) {
          return candidate;
        }
        return null;
      },
    },
    user: {
      findUnique: async () => existingUser,
    },
    $transaction: async (fn) => fn(tx),
  };
}

test("1 & 4. Existing user cannot accept invitation without authentication", async () => {
  const rawToken = "valid-opaque-token-1234567890abcdef";
  const db = createMockInviteDb({
    candidate: {
      id: "m-inv-1",
      workspaceId: "ws-1",
      status: "invited",
      invitedEmail: "existing@example.com",
      inviteTokenHash: hashToken(rawToken),
      inviteRevokedAt: null,
      inviteExpiresAt: new Date(Date.now() + 60_000),
      workspace: { id: "ws-1", name: "تست" },
    },
    existingUser: { id: "u-existing", email: "existing@example.com", isActive: true },
  });

  const result = await acceptWorkspaceInvite({
    rawToken,
    authenticatedUser: null,
    db,
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 401);
  assert.equal(result.code, "AUTH_REQUIRED_FOR_EXISTING_USER");
});

test("2. Existing user can accept invitation with matching authenticated session", async () => {
  const rawToken = "valid-opaque-token-1234567890abcdef";
  const db = createMockInviteDb({
    candidate: {
      id: "m-inv-1",
      workspaceId: "ws-1",
      status: "invited",
      invitedEmail: "existing@example.com",
      inviteTokenHash: hashToken(rawToken),
      inviteRevokedAt: null,
      inviteExpiresAt: new Date(Date.now() + 60_000),
      workspace: { id: "ws-1", name: "تست" },
    },
    existingUser: { id: "u-existing", email: "existing@example.com", name: "سارا", isActive: true },
  });

  const result = await acceptWorkspaceInvite({
    rawToken,
    authenticatedUser: { id: "u-existing", email: "existing@example.com" },
    db,
  });

  assert.equal(result.ok, true);
  assert.equal(result.isNewUser, false);
  assert.equal(result.member.status, "active");
});

test("3. Different authenticated user cannot accept invitation", async () => {
  const rawToken = "valid-opaque-token-1234567890abcdef";
  const db = createMockInviteDb({
    candidate: {
      id: "m-inv-1",
      workspaceId: "ws-1",
      status: "invited",
      invitedEmail: "existing@example.com",
      inviteTokenHash: hashToken(rawToken),
      inviteRevokedAt: null,
      inviteExpiresAt: new Date(Date.now() + 60_000),
      workspace: { id: "ws-1", name: "تست" },
    },
    existingUser: { id: "u-existing", email: "existing@example.com", isActive: true },
  });

  const result = await acceptWorkspaceInvite({
    rawToken,
    authenticatedUser: { id: "u-attacker", email: "attacker@example.com" },
    db,
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 403);
  assert.equal(result.code, "INVITE_EMAIL_MISMATCH");
});

test("5. Concurrent invitation acceptance only allows one claim", async () => {
  const rawToken = "valid-opaque-token-1234567890abcdef";
  const db = createMockInviteDb({
    candidate: {
      id: "m-inv-1",
      workspaceId: "ws-1",
      status: "invited",
      invitedEmail: "newuser@example.com",
      inviteTokenHash: hashToken(rawToken),
      inviteRevokedAt: null,
      inviteExpiresAt: new Date(Date.now() + 60_000),
      workspace: { id: "ws-1", name: "تست" },
    },
    existingUser: null,
    claimCountSequence: [1, 0],
  });

  const [first, second] = await Promise.all([
    acceptWorkspaceInvite({ rawToken, name: "کاربر جدید", password: "Password123!", db }),
    acceptWorkspaceInvite({ rawToken, name: "کاربر جدید", password: "Password123!", db }),
  ]);

  assert.equal(first.ok, true);
  assert.equal(first.isNewUser, true);
  assert.equal(second.ok, false);
  assert.equal(second.status, 409);
  assert.equal(second.code, "INVITE_ALREADY_USED");
});

test("6. Re-inviting a revoked email reuses the existing WorkspaceMember record", async () => {
  const db = createMockInviteDb({
    existingByInviteEmail: {
      id: "m-revoked-1",
      status: "invited",
      inviteRevokedAt: new Date("2026-12-01T10:00:00Z"),
      inviteExpiresAt: new Date("2026-12-08T10:00:00Z"),
    },
  });

  const result = await inviteWorkspaceMember({
    actor: { id: "m-owner", workspaceId: "ws-1", role: "owner", status: "active" },
    email: "revoked@example.com",
    role: "agent",
    preset: "restricted",
    db,
  });

  assert.equal(result.ok, true);
  assert.equal(db.deletedMember, false);
  assert.equal(db.updatedMemberId, "m-revoked-1");
  assert.equal(result.member.id, "m-revoked-1");
});

test("7. Revoked invitation cannot be accepted with the old token", async () => {
  const rawToken = "revoked-opaque-token-1234567890abcd";
  const db = createMockInviteDb({
    candidate: {
      id: "m-inv-revoked",
      workspaceId: "ws-1",
      status: "invited",
      invitedEmail: "revoked@example.com",
      inviteTokenHash: hashToken(rawToken),
      inviteRevokedAt: new Date(),
      inviteExpiresAt: new Date(Date.now() + 60_000),
      workspace: { id: "ws-1", name: "تست" },
    },
  });

  const result = await acceptWorkspaceInvite({
    rawToken,
    name: "کاربر",
    password: "Password123!",
    db,
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 400);
  assert.equal(result.code, "INVALID_OR_EXPIRED_INVITE");
});

test("8 & 9. Authentication rate limiting enforces limits and handles concurrent bursts", async () => {
  const buckets = new Map();
  const atomicMockStore = {
    consume: async ({ key, now, nextReset }) => {
      const existing = buckets.get(key);
      if (!existing || existing.resetAt <= now) {
        const next = { count: 1, resetAt: nextReset };
        buckets.set(key, next);
        return { ...next };
      }
      existing.count += 1;
      return { ...existing };
    },
  };

  const now = new Date("2026-12-17T12:00:00Z");
  const attempts = await Promise.all(
    Array.from({ length: 15 }, () =>
      consumeRateLimit({
        scope: "login",
        ip: "203.0.113.10",
        identifier: "user@example.com",
        max: 10,
        windowMs: 900_000,
        now,
        store: atomicMockStore,
      }),
    ),
  );

  const allowedCount = attempts.filter((item) => item.allowed).length;
  const blockedCount = attempts.filter((item) => !item.allowed).length;

  assert.equal(allowedCount, 10);
  assert.equal(blockedCount, 5);
  assert.ok(attempts[14].retryAfterSeconds >= 1);
});

test("10. User deletion is restricted when referenced by WorkspaceMember & RateLimitBucket exists in SQL", () => {
  const schema = fs.readFileSync(path.resolve(process.cwd(), "prisma/schema.prisma"), "utf8");
  const migration = fs.readFileSync(
    path.resolve(process.cwd(), "prisma/migrations/0001_init/migration.sql"),
    "utf8",
  );

  assert.match(schema, /user\s+User\?\s+@relation\(fields:\s*\[userId\],\s*references:\s*\[id\],\s*onDelete:\s*Restrict\)/);
  assert.match(migration, /"WorkspaceMember_userId_fkey" FOREIGN KEY \("userId"\) REFERENCES "User"\("id"\) ON DELETE RESTRICT/);
  assert.match(migration, /CREATE TABLE "RateLimitBucket"/);
  assert.match(migration, /member_active_requires_user/);
});

test("11. Trusted proxy handling ignores spoofed forwarded headers unless explicitly enabled", () => {
  const spoofedRequest = {
    ip: "198.51.100.25",
    headers: new Headers({
      "x-forwarded-for": "203.0.113.99, 10.0.0.1",
      "x-real-ip": "203.0.113.88",
    }),
  };

  assert.equal(getClientIp(spoofedRequest, { trustedProxy: false }), "198.51.100.25");
  assert.equal(getClientIp({ headers: spoofedRequest.headers }, { trustedProxy: false }), "direct");
  assert.equal(getClientIp(spoofedRequest, { trustedProxy: true }), "203.0.113.88");
});

test("12. IP-level login rate limiting blocks password spraying across distinct emails", async () => {
  const buckets = new Map();
  const now = new Date("2026-12-17T12:00:00Z");
  const store = {
    consume: async ({ key, now: reqNow, nextReset }) => {
      const existing = buckets.get(key);
      if (!existing || existing.resetAt <= reqNow) {
        const next = { count: 1, resetAt: nextReset };
        buckets.set(key, next);
        return { ...next };
      }
      existing.count += 1;
      return { ...existing };
    },
  };

  const request = { ip: "198.51.100.50", headers: new Headers() };
  const prevIpMax = process.env.LOGIN_IP_RATE_LIMIT_MAX;
  process.env.LOGIN_IP_RATE_LIMIT_MAX = "3";

  try {
    const r1 = await enforceLoginRateLimit({ request, email: "a@example.com", store });
    const r2 = await enforceLoginRateLimit({ request, email: "b@example.com", store });
    const r3 = await enforceLoginRateLimit({ request, email: "c@example.com", store });
    const r4 = await enforceLoginRateLimit({ request, email: "d@example.com", store });

    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
    assert.equal(r3.ok, true);
    assert.equal(r4.ok, false);
    assert.equal(r4.response.status, 429);
  } finally {
    if (prevIpMax === undefined) delete process.env.LOGIN_IP_RATE_LIMIT_MAX;
    else process.env.LOGIN_IP_RATE_LIMIT_MAX = prevIpMax;
  }

  assert.ok(now);
});

test("13. Bounded RateLimitBucket cleanup is safe and errors never break rate limiting", async () => {
  let receivedBatchSize = 0;
  const deleted = await cleanupExpiredRateLimitBuckets({
    batchSize: 50,
    store: {
      cleanup: async ({ batchSize }) => {
        receivedBatchSize = batchSize;
        return 12;
      },
    },
  });
  assert.equal(receivedBatchSize, 50);
  assert.equal(deleted, 12);

  // Failing cleanup must not throw or block consumeRateLimit
  const rateResult = await consumeRateLimit({
    scope: "login",
    ip: "direct",
    identifier: "user@example.com",
    cleanupProbability: 1,
    store: {
      consume: async ({ nextReset }) => ({ count: 1, resetAt: nextReset }),
      cleanup: async () => {
        throw new Error("Simulated DB cleanup failure");
      },
    },
  });
  assert.equal(rateResult.allowed, true);
});

test("14. Concurrent new user invitation handles P2002 with controlled 409 conflict", async () => {
  const rawToken = "valid-opaque-token-1234567890abcdef";
  const db = {
    workspaceMember: {
      findUnique: async () => ({
        id: "m-inv-1",
        workspaceId: "ws-1",
        status: "invited",
        invitedEmail: "race@example.com",
        inviteTokenHash: hashToken(rawToken),
        inviteRevokedAt: null,
        inviteExpiresAt: new Date(Date.now() + 60_000),
        workspace: { id: "ws-1", name: "تست" },
      }),
    },
    user: {
      findUnique: async () => null,
    },
    $transaction: async () => {
      const err = new Error("Unique constraint failed");
      err.code = "P2002";
      throw err;
    },
  };

  const result = await acceptWorkspaceInvite({
    rawToken,
    name: "کاربر جدید",
    password: "Password123!",
    db,
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
  assert.equal(result.code, "CONCURRENT_USER_OR_INVITE");
});
