import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { hashToken } from "../../src/lib/auth/crypto.js";
import { isSafeImageUrl, serializeProperty } from "../../src/lib/services/crm-helpers.js";
import {
  archiveProperty,
  createProperty,
  listProperties,
  updateProperty,
} from "../../src/lib/services/property-service.js";
import {
  createPropertyShare,
  isShareCurrentlyValid,
  resolvePublicPropertyShare,
  revokePropertyShare,
  submitPublicInquiry,
} from "../../src/lib/services/share-service.js";

function makeActor({
  id = "m-1",
  workspaceId = "ws-1",
  role = "agent",
  permissions = ["properties.view", "properties.create", "properties.edit", "sharing.create", "sharing.revoke"],
  propView = "own",
  propManage = "own",
} = {}) {
  return {
    id,
    workspaceId,
    role,
    status: "active",
    permissions,
    dataScopes: [{ resource: "properties", viewScope: propView, manageScope: propManage }],
  };
}

test("isSafeImageUrl allows safe paths and rejects dangerous schemes", () => {
  assert.equal(isSafeImageUrl("/images/property-2.jpg"), true);
  assert.equal(isSafeImageUrl("https://cdn.example.com/p.jpg"), true);
  assert.equal(isSafeImageUrl("javascript:alert(1)"), false);
  assert.equal(isSafeImageUrl("data:image/svg+xml;base64,abc"), false);
  assert.equal(isSafeImageUrl("//evil.com/a.jpg"), false);
  assert.equal(isSafeImageUrl("/images/../secret"), false);
});

test("serializeProperty converts BigInt values and sorts images", () => {
  const dto = serializeProperty({
    id: "p-1",
    workspaceId: "ws-1",
    code: "MF-1042",
    title: "آپارتمان تست",
    dealType: "sale",
    propertyType: "apartment",
    status: "active",
    city: "تهران",
    district: "ونک",
    address: "خیابان محرمانه",
    area: 120,
    price: 15_000_000_000n,
    deposit: null,
    monthlyRent: null,
    viewsCount: 12,
    inquiriesCount: 3,
    images: [
      { id: "img-2", url: "/images/b.jpg", sortOrder: 2 },
      { id: "img-1", url: "/images/a.jpg", sortOrder: 0 },
    ],
    createdAt: new Date("2026-12-01T10:00:00Z"),
    updatedAt: new Date("2026-12-01T10:00:00Z"),
  });

  assert.equal(dto.price, 15_000_000_000);
  assert.equal(typeof dto.price, "number");
  assert.deepEqual(dto.images, ["/images/a.jpg", "/images/b.jpg"]);
  assert.equal(dto.views, 12);
  assert.equal(dto.inquiries, 3);
});

test("Property scoping: own vs workspace and cross-workspace assignment rejection", async () => {
  const capturedWhere = [];
  const db = {
    property: {
      count: async ({ where }) => {
        capturedWhere.push(where);
        return 0;
      },
      findMany: async ({ where }) => {
        capturedWhere.push(where);
        return [];
      },
      findFirst: async () => null,
    },
    workspaceMember: {
      findFirst: async () => null,
    },
  };

  const ownAgent = makeActor({ id: "m-a", propView: "own", propManage: "own" });
  await listProperties({ actor: ownAgent, db });
  assert.deepEqual(capturedWhere[0], { workspaceId: "ws-1", agentId: "m-a" });

  // Agent with own manageScope cannot assign property to another member
  const assignDenied = await createProperty({
    actor: ownAgent,
    input: {
      title: "ملک جدید",
      dealType: "sale",
      propertyType: "apartment",
      district: "ونک",
      area: 100,
      agentId: "m-other",
    },
    db,
  });
  assert.equal(assignDenied.ok, false);
  assert.equal(assignDenied.status, 403);

  // Manager with workspace manageScope still cannot assign cross-workspace member
  const manager = makeActor({ id: "m-mgr", role: "manager", propView: "workspace", propManage: "workspace" });
  const crossWs = await createProperty({
    actor: manager,
    input: {
      title: "ملک جدید",
      dealType: "sale",
      propertyType: "apartment",
      district: "ونک",
      area: 100,
      agentId: "m-ws2",
    },
    db,
  });
  assert.equal(crossWs.ok, false);
  assert.equal(crossWs.status, 400);
  assert.equal(crossWs.code, "INVALID_ASSIGNEE");
});

test("Property code generation retries safely on P2002 conflict", async () => {
  let attempts = 0;
  const createdCodes = [];
  const db = {
    $transaction: async (fn) => {
      const tx = {
        workspace: {
          findUnique: async () => ({ defaultPropertyStatus: "draft" }),
        },
        property: {
          findMany: async () => [{ code: "MF-1042" }],
          create: async ({ data }) => {
            attempts += 1;
            createdCodes.push(data.code);
            if (attempts === 1) {
              const err = new Error("Unique violation");
              err.code = "P2002";
              throw err;
            }
            return {
              id: "p-created",
              ...data,
              images: [],
              createdAt: new Date(),
              updatedAt: new Date(),
            };
          },
        },
        activityLog: {
          create: async () => ({}),
        },
      };
      return fn(tx);
    },
  };

  const result = await createProperty({
    actor: makeActor(),
    input: {
      title: "واحد تازه",
      dealType: "sale",
      propertyType: "apartment",
      district: "سعادت‌آباد",
      area: 90,
      price: 9_000_000_000,
      images: ["/images/property-2.jpg"],
    },
    db,
  });

  assert.equal(result.ok, true);
  assert.equal(attempts, 2);
  assert.equal(result.property.status, "draft");
  assert.equal(result.property.code, "MF-1043");
});

test("Property archive is non-destructive and sets status=archived", async () => {
  let updatedData = null;
  const db = {
    property: {
      findFirst: async () => ({ id: "p-1", title: "ملک ۱", status: "active" }),
    },
    $transaction: async (fn) =>
      fn({
        property: {
          update: async ({ data }) => {
            updatedData = data;
            return {
              id: "p-1",
              workspaceId: "ws-1",
              code: "MF-1042",
              title: "ملک ۱",
              dealType: "sale",
              propertyType: "apartment",
              status: "archived",
              district: "ونک",
              area: 100,
              images: [],
              createdAt: new Date(),
              updatedAt: new Date(),
            };
          },
        },
        activityLog: { create: async () => ({}) },
      }),
  };

  const res = await archiveProperty({ actor: makeActor(), propertyId: "p-1", db });
  assert.equal(res.ok, true);
  assert.deepEqual(updatedData, { status: "archived" });
  assert.equal(res.property.status, "archived");
});

test("Property updates respect manageScope ownership", async () => {
  const db = {
    property: {
      findFirst: async ({ where }) =>
        where.agentId === "m-owner" ? { id: "p-1", dealType: "sale", status: "active" } : null,
    },
  };
  const res = await updateProperty({
    actor: makeActor({ id: "m-other", propManage: "own" }),
    propertyId: "p-1",
    input: { title: "تغییر غیرمجاز" },
    db,
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 404);
});

test("Public sharing: unique opaque tokens, no silent revoke, strict privacy & inquiry transaction", async () => {
  const shares = new Map();
  let viewsCreated = 0;
  let inquiriesCount = 0;
  let createdCustomer = null;
  let createdInteraction = null;

  const propertyRecord = {
    id: "p-1",
    workspaceId: "ws-1",
    code: "MF-1042",
    title: "آپارتمان سعادت‌آباد",
    description: "نورگیر عالی",
    dealType: "sale",
    propertyType: "apartment",
    status: "active",
    city: "تهران",
    district: "سعادت‌آباد",
    address: "پلاک ۲۲ محرمانه",
    area: 140,
    price: 12_000_000_000n,
    deposit: null,
    monthlyRent: null,
    amenities: ["پارکینگ"],
    agentId: "m-1",
    images: [{ url: "/images/property-2.jpg", sortOrder: 0 }],
    agent: { title: "مشاور ارشد", user: { name: "علی", phone: "09120001111" } },
  };

  const db = {
    property: {
      findFirst: async () => ({ id: "p-1", workspaceId: "ws-1", title: "آپارتمان سعادت‌آباد", code: "MF-1042", status: "active" }),
      update: async ({ data }) => {
        if (data?.inquiriesCount?.increment) inquiriesCount += data.inquiriesCount.increment;
        return propertyRecord;
      },
    },
    propertyShare: {
      findUnique: async ({ where }) => {
        const share = shares.get(where.tokenHash);
        if (!share) return null;
        return {
          ...share,
          workspace: { name: "دفتر تست", city: "تهران" },
          property: {
            ...propertyRecord,
            // Simulate SQL select excluding address
            address: undefined,
          },
        };
      },
      findFirst: async ({ where }) => {
        for (const s of shares.values()) {
          if (s.id === where.id && s.workspaceId === where.workspaceId) return s;
        }
        return null;
      },
    },
    $transaction: async (fn) =>
      fn({
        propertyShare: {
          findUnique: async ({ where }) => {
            const share = shares.get(where.tokenHash);
            return share ? { ...share, property: propertyRecord } : null;
          },
          create: async ({ data }) => {
            const rec = { id: `sh-${shares.size + 1}`, ...data, revokedAt: null, createdAt: new Date() };
            shares.set(rec.tokenHash, rec);
            return rec;
          },
          update: async ({ where, data }) => {
            for (const [k, v] of shares.entries()) {
              if (v.id === where.id) {
                const next = { ...v, ...data };
                shares.set(k, next);
                return next;
              }
            }
            return null;
          },
        },
        propertyView: {
          create: async () => {
            viewsCreated += 1;
          },
        },
        property: {
          update: async ({ data }) => {
            if (data?.viewsCount?.increment) viewsCreated += 0;
            if (data?.inquiriesCount?.increment) inquiriesCount += data.inquiriesCount.increment;
          },
        },
        customer: {
          create: async ({ data }) => {
            createdCustomer = { id: "c-lead-1", ...data };
            return createdCustomer;
          },
        },
        customerInteraction: {
          create: async ({ data }) => {
            createdInteraction = { id: "i-1", ...data };
            return createdInteraction;
          },
        },
        activityLog: { create: async () => ({}) },
      }),
  };

  const actor = makeActor();
  const s1 = await createPropertyShare({ actor, propertyId: "p-1", showAgentContact: false, db });
  const s2 = await createPropertyShare({ actor, propertyId: "p-1", showAgentContact: true, db });

  assert.equal(s1.ok, true);
  assert.equal(s2.ok, true);
  assert.notEqual(s1.token, s2.token);
  // Raw tokens are NEVER stored in DB
  assert.equal(shares.has(s1.token), false);
  assert.equal(shares.has(hashToken(s1.token)), true);
  assert.equal(shares.has(hashToken(s2.token)), true);

  // Resolve s1: strict privacy check (no exact address, no agent when showAgentContact=false)
  const resolved1 = await resolvePublicPropertyShare({ rawToken: s1.token, db });
  assert.equal(resolved1.ok, true);
  assert.equal("address" in resolved1.data.property, false);
  assert.equal(resolved1.data.property.district, "سعادت‌آباد");
  assert.equal(resolved1.data.agent, null);
  assert.equal(viewsCreated, 1);

  // Revoke s1; s2 stays active!
  const revoked = await revokePropertyShare({ actor, propertyId: "p-1", shareId: s1.share.id, db });
  assert.equal(revoked.ok, true);

  const resolvedAfterRevoke = await resolvePublicPropertyShare({ rawToken: s1.token, db });
  assert.equal(resolvedAfterRevoke.ok, false);
  assert.equal(resolvedAfterRevoke.status, 404);

  const resolved2 = await resolvePublicPropertyShare({ rawToken: s2.token, db });
  assert.equal(resolved2.ok, true);
  assert.equal(resolved2.data.agent?.phone, "09120001111");

  // Expired share check
  assert.equal(
    isShareCurrentlyValid(
      {
        isActive: true,
        revokedAt: null,
        expiresAt: new Date("2026-01-01T00:00:00Z"),
        property: { status: "active" },
      },
      new Date("2026-12-01T00:00:00Z"),
    ),
    false,
  );

  // Transactional inquiry + rate limit
  const buckets = new Map();
  const rateLimitStore = {
    consume: async ({ key, now, nextReset }) => {
      const existing = buckets.get(key);
      if (!existing || existing.resetAt <= now) {
        const next = { count: 1, resetAt: nextReset };
        buckets.set(key, next);
        return next;
      }
      existing.count += 1;
      return { count: existing.count, resetAt: existing.resetAt };
    },
  };

  const inq = await submitPublicInquiry({
    rawToken: s2.token,
    name: "آقای رضایی",
    phone: "09123334455",
    note: "بازدید پنجشنبه عصر",
    ip: "127.0.0.1",
    rateLimitStore,
    db,
  });

  assert.equal(inq.ok, true);
  assert.equal(createdCustomer.status, "lead");
  assert.equal(createdCustomer.workspaceId, "ws-1");
  assert.equal(createdInteraction.propertyId, "p-1");
  assert.equal(inquiriesCount, 1);

  for (let i = 0; i < 4; i += 1) {
    await submitPublicInquiry({
      rawToken: s2.token,
      name: "تست",
      phone: "09120000000",
      ip: "127.0.0.1",
      rateLimitStore,
      db,
    });
  }
  const blocked = await submitPublicInquiry({
    rawToken: s2.token,
    name: "تست",
    phone: "09120000000",
    ip: "127.0.0.1",
    rateLimitStore,
    db,
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.status, 429);
});

test("Migration 0002 enforces Customer.archivedAt and nullable FK workspace triggers", () => {
  const migrationPath = path.resolve(
    process.cwd(),
    "prisma/migrations/20261218214530_core_crm_archival_integrity/migration.sql",
  );
  const sql = fs.readFileSync(migrationPath, "utf8");
  assert.match(sql, /ADD COLUMN\s+"archivedAt"/);
  assert.match(sql, /Property_agent_workspace_check/);
  assert.match(sql, /Customer_agent_workspace_check/);
  assert.match(sql, /CustomerInteraction_actor_workspace_check/);
  assert.match(sql, /CustomerInteraction_property_workspace_check/);
  assert.match(sql, /FollowUp_assignee_workspace_check/);
  assert.match(sql, /FollowUp_property_workspace_check/);
  assert.match(sql, /PropertyShare_createdBy_workspace_check/);
});
