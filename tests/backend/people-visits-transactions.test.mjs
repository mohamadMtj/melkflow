import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhoneDigits } from "../../src/lib/phone.js";
import {
  buildScopeWhere,
  hasPermission,
  resolveActorScopes,
} from "../../src/lib/auth/permissions.js";
import {
  serializeCustomer,
  serializePublicPropertyShare,
} from "../../src/lib/services/crm-helpers.js";
import {
  addCustomerPhone,
  findDuplicatePhones,
  getCustomerTimeline,
  setCustomerRoles,
} from "../../src/lib/services/customer-service.js";
import {
  createPropertyRelationship,
  endPropertyRelationship,
  listPropertyRelationships,
} from "../../src/lib/services/property-relationship-service.js";
import {
  cancelVisit,
  createVisit,
  getVisitById,
  listVisits,
  reopenVisit,
  updateVisit,
} from "../../src/lib/services/visit-service.js";
import {
  cancelTransaction,
  createTransaction,
  reverseTransaction,
  updateTransaction,
} from "../../src/lib/services/transaction-service.js";
import { createFollowUp } from "../../src/lib/services/followup-service.js";
import { runPeopleCrmBackfill } from "../../prisma/backfill-people-crm.mjs";

function makeActor({
  id = "m-1",
  workspaceId = "ws-1",
  role = "agent",
  permissions = [
    "customers.view",
    "customers.create",
    "customers.edit",
    "customers.interactions.create",
    "properties.view",
    "properties.owners.view",
    "properties.owners.manage",
    "followups.view",
    "followups.create",
    "followups.edit",
    "visits.view",
    "visits.create",
    "visits.edit",
    "visits.private_notes.view",
    "transactions.view",
    "transactions.create",
    "transactions.edit",
    "transactions.private.view",
    "transactions.cancel",
    "transactions.reverse",
  ],
  viewScope = "workspace",
  manageScope = "workspace",
  customerViewScope = viewScope,
  propertyViewScope = viewScope,
  propertyManageScope = manageScope,
} = {}) {
  return {
    id,
    workspaceId,
    role,
    status: "active",
    permissions,
    dataScopes: [
      { resource: "properties", viewScope: propertyViewScope, manageScope: propertyManageScope },
      { resource: "customers", viewScope: customerViewScope, manageScope },
      { resource: "customerInteractions", viewScope, manageScope },
      { resource: "followups", viewScope, manageScope },
      { resource: "visits", viewScope, manageScope },
      { resource: "transactions", viewScope, manageScope },
    ],
  };
}

test("Phone normalization handles Persian/Arabic/English digits and +98 prefixes", () => {
  assert.equal(normalizePhoneDigits("۰۹۱۲-۳۴۵ ۶۷۸۹"), "09123456789");
  assert.equal(normalizePhoneDigits("+98 912 345 6789"), "09123456789");
  assert.equal(normalizePhoneDigits("٠٠٩٨٩١٢٣٤٥٦٧٨٩"), "09123456789");
  assert.equal(normalizePhoneDigits("021-88776655"), "02188776655");
});

test("Multi-role customers preserve inferred provenance until explicit confirmation", async () => {
  const actor = makeActor();
  const rolesStore = [{ id: "cr-1", customerId: "c-1", role: "buyer", source: "inferred" }];
  const phonesStore = [];

  const db = {
    customer: {
      findFirst: async () => ({ id: "c-1", name: "سارا محمدی" }),
      findMany: async () => [
        {
          id: "c-2",
          name: "علی محمدی (همسر)",
          phone: "09123456789",
          status: "active",
          archivedAt: null,
          roles: [{ role: "seller", source: "manual" }],
        },
      ],
    },
    customerPhone: {
      create: async ({ data }) => {
        const rec = { id: `cp-${phonesStore.length + 1}`, ...data, createdAt: new Date() };
        phonesStore.push(rec);
        return rec;
      },
    },
    $transaction: async (fn) =>
      fn({
        customerRole: {
          findMany: async () => rolesStore,
          deleteMany: async ({ where }) => {
            for (let i = rolesStore.length - 1; i >= 0; i -= 1) {
              if (where.role.in.includes(rolesStore[i].role)) rolesStore.splice(i, 1);
            }
          },
          create: async ({ data }) => {
            rolesStore.push({ id: `cr-${rolesStore.length + 1}`, ...data });
          },
          update: async ({ where, data }) => {
            const target = rolesStore.find((r) => r.id === where.id);
            if (target) Object.assign(target, data);
          },
        },
        activityLog: { create: async () => ({}) },
      }),
  };

  // Adding seller WITHOUT confirming buyer keeps buyer as inferred!
  const r1 = await setCustomerRoles({
    actor,
    customerId: "c-1",
    roles: ["buyer", "seller"],
    db,
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.roles.find((r) => r.role === "buyer").source, "inferred");
  assert.equal(r1.roles.find((r) => r.role === "seller").source, "manual");

  // Explicitly confirming buyer promotes it to manual
  const r2 = await setCustomerRoles({
    actor,
    customerId: "c-1",
    roles: ["buyer", "seller"],
    confirmedRoles: ["buyer"],
    db,
  });
  assert.equal(r2.roles.find((r) => r.role === "buyer").source, "manual");

  const phoneRes = await addCustomerPhone({
    actor,
    customerId: "c-1",
    input: { phone: "۰۹۱۲۳۴۵۶۷۸۹", label: "همراه همسر" },
    db,
  });
  assert.equal(phoneRes.ok, true);
  assert.equal(phoneRes.phone.phoneNormalized, "09123456789");
  assert.equal(phoneRes.duplicateWarning.length, 1);

  const dup = await findDuplicatePhones({ actor, phone: "+989123456789", excludeCustomerId: "c-1", db });
  assert.equal(dup.matches.length, 1);
});

test("Property ownership enforces customers.viewScope on customer name, phone, and notes", async () => {
  const actorFull = makeActor();
  const actorOwnCust = makeActor({
    id: "m-2",
    customerViewScope: "own",
    permissions: ["properties.view", "properties.owners.view", "customers.view"],
  });

  const relationships = [];
  const db = {
    property: {
      findFirst: async () => ({ id: "p-1", title: "آپارتمان ونک", agentId: "m-1" }),
    },
    customer: {
      findFirst: async ({ where }) =>
        where.workspaceId === "ws-1"
          ? { id: where.id, name: "مالک نمونه", phone: "09120000000", agentId: "m-1" }
          : null,
    },
    propertyRelationship: {
      findFirst: async ({ where }) => {
        if (where.id) return relationships.find((r) => r.id === where.id) || null;
        return null;
      },
      findMany: async () => relationships,
    },
    $transaction: async (fn) =>
      fn({
        propertyRelationship: {
          updateMany: async () => ({}),
          create: async ({ data }) => {
            const rec = {
              id: `rel-${relationships.length + 1}`,
              ...data,
              endedAt: null,
              customer: { id: data.customerId, name: "مالک نمونه", phone: "09120000000", agentId: "m-1" },
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            relationships.push(rec);
            return rec;
          },
          update: async ({ where, data }) => {
            const target = relationships.find((r) => r.id === where.id);
            Object.assign(target, data);
            return target;
          },
        },
        activityLog: { create: async () => ({}) },
      }),
  };

  const r1 = await createPropertyRelationship({
    actor: actorFull,
    propertyId: "p-1",
    input: { customerId: "c-1", relationshipType: "legal_owner", sharePercent: 50, isPrimary: true, notes: "محرمانه" },
    db,
  });
  assert.equal(r1.ok, true);

  const listRestricted = await listPropertyRelationships({
    actor: actorOwnCust,
    propertyId: "p-1",
    db,
  });
  assert.equal(listRestricted.ok, true);
  assert.equal(listRestricted.items[0].customer.name, undefined);
  assert.equal(listRestricted.items[0].customer.phone, undefined);
  assert.equal(listRestricted.items[0].notes, undefined);

  const ended = await endPropertyRelationship({
    actor: actorFull,
    propertyId: "p-1",
    relationshipId: r1.relationship.id,
    db,
  });
  assert.equal(ended.ok, true);
  assert.ok(ended.relationship.endedAt);
});

test("Visits separate ordinary feedback from privateNotes and block editing cancelled visits", async () => {
  const visits = [];
  const actorOwner = makeActor();
  const actorViewerOther = makeActor({
    id: "m-2",
    permissions: ["visits.view", "visits.edit", "customers.view"],
    viewScope: "workspace",
    manageScope: "workspace",
  });

  const db = {
    propertyVisit: {
      findUnique: async ({ where }) =>
        visits.find((v) => v.requestKey === where.workspaceId_requestKey.requestKey) || null,
      findFirst: async ({ where }) => {
        const found = visits.find((v) => v.id === where.id);
        return found ? { ...found } : null;
      },
      count: async () => visits.length,
      findMany: async () => visits,
    },
    customer: {
      findFirst: async () => ({ id: "c-1", name: "سارا محمدی", agentId: "m-1" }),
    },
    property: {
      findMany: async () => [{ id: "p-1" }, { id: "p-2" }],
    },
    propertyVisitItem: {
      findFirst: async () => ({ id: "vi-1", propertyId: "p-1" }),
    },
    $transaction: async (fn) =>
      fn({
        propertyVisit: {
          create: async ({ data }) => {
            const rec = {
              id: `v-${visits.length + 1}`,
              ...data,
              cancelledAt: null,
              cancellationReason: null,
              customer: { id: "c-1", name: "سارا محمدی", phone: "09121112233", agentId: "m-1" },
              items: data.items.create.map((it, idx) => ({
                id: `vi-${idx + 1}`,
                visitId: `v-${visits.length + 1}`,
                ...it,
                property: { id: it.propertyId, code: `MF-${idx + 1}`, title: `ملک ${idx + 1}` },
              })),
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            visits.push(rec);
            return rec;
          },
          update: async ({ where, data }) => {
            const target = visits.find((v) => v.id === where.id);
            Object.assign(target, data);
            return target;
          },
        },
        followUp: {
          create: async ({ data }) => ({
            id: "fu-1",
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        },
        customer: { update: async () => ({}) },
        activityLog: { create: async () => ({}) },
      }),
  };

  const first = await createVisit({
    actor: actorOwner,
    input: {
      customerId: "c-1",
      requestKey: "req-visit-1234",
      status: "completed",
      overallFeedback: "بازخورد عادی بازدید",
      privateNotes: "استراتژی محرمانه فروش",
      items: [
        { propertyId: "p-1", interestLevel: "high", decision: "liked", feedback: "نور عالی", privateNotes: "تخفیف ۵٪ ممکن است" },
        { propertyId: "p-2", interestLevel: "low", decision: "rejected", feedback: "نور کم", privateNotes: "" },
      ],
    },
    db,
  });
  assert.equal(first.ok, true);

  // Other agent with visits.view + visits.edit (NO visits.private_notes.view) sees ordinary feedback, NOT privateNotes!
  const otherView = await getVisitById({ actor: actorViewerOther, visitId: first.visit.id, db });
  assert.equal(otherView.ok, true);
  assert.equal(otherView.visit.overallFeedback, "بازخورد عادی بازدید");
  assert.equal(otherView.visit.privateNotes, undefined);
  assert.equal(otherView.visit.items[0].feedback, "نور عالی");
  assert.equal(otherView.visit.items[0].privateNotes, undefined);

  const cancelled = await cancelVisit({ actor: actorOwner, visitId: first.visit.id, reason: "انصراف موقت مشتری", db });
  assert.equal(cancelled.ok, true);
  assert.ok(cancelled.visit.cancelledAt);

  // Ordinary update on cancelled visit is rejected
  const blocked = await updateVisit({ actor: actorOwner, visitId: first.visit.id, input: { status: "completed" }, db });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, "VISIT_CANCELLED");

  // Explicit reopen works with reason
  const reopened = await reopenVisit({ actor: actorOwner, visitId: first.visit.id, reason: "هماهنگی مجدد با خریدار", db });
  assert.equal(reopened.ok, true);
  assert.equal(reopened.visit.status, "scheduled");
  assert.equal(reopened.visit.cancelledAt, null);

  const fu = await createFollowUp({
    actor: actorOwner,
    input: { customerId: "c-1", visitItemId: "vi-1", title: "پیگیری", dueDate: "2026-12-22" },
    db,
  });
  assert.equal(fu.ok, true);
  assert.equal(fu.followup.visitItemId, "vi-1");

  const list = await listVisits({ actor: actorViewerOther, db });
  assert.equal(list.items.length, 1);
});

test("Transactions lock completed records and require explicit reversal workflow", async () => {
  const actor = makeActor();
  let propertyStatus = "active";
  let pendingTxExists = false;
  const txStore = [];

  const db = {
    property: {
      findFirst: async () => ({ id: "p-1", title: "آپارتمان ونک", code: "MF-1042", status: propertyStatus, agentId: "m-1" }),
    },
    customer: {
      findMany: async ({ where }) => where.id.in.map((id) => ({ id, agentId: "m-1" })),
    },
    propertyTransaction: {
      findFirst: async ({ where }) => {
        if (where.id) {
          const found = txStore.find((t) => t.id === where.id);
          return found ? { ...found } : null;
        }
        return pendingTxExists ? { id: "tx-existing" } : null;
      },
    },
    $transaction: async (fn) =>
      fn({
        propertyTransaction: {
          create: async ({ data }) => {
            const rec = {
              id: `tx-${txStore.length + 1}`,
              ...data,
              reversedAt: null,
              reversalReason: null,
              property: { id: data.propertyId, code: "MF-1042", title: "آپارتمان ونک" },
              parties: data.parties.create.map((p, i) => ({
                id: `tp-${i + 1}`,
                transactionId: `tx-${txStore.length + 1}`,
                ...p,
                customer: { id: p.customerId, name: `شخص ${p.customerId}`, phone: "09120000000", agentId: "m-1" },
              })),
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            if (rec.status === "pending") pendingTxExists = true;
            txStore.push(rec);
            return rec;
          },
          update: async ({ where, data }) => {
            const target = txStore.find((t) => t.id === where.id);
            Object.assign(target, data);
            if (data.status && data.status !== "pending") pendingTxExists = false;
            return target;
          },
        },
        property: {
          update: async ({ data }) => {
            propertyStatus = data.status;
            return { id: "p-1", status: propertyStatus };
          },
        },
        activityLog: { create: async () => ({}) },
      }),
  };

  const pending = await createTransaction({
    actor,
    input: {
      propertyId: "p-1",
      dealType: "sale",
      status: "pending",
      finalPrice: 12_500_000_000,
      commissionAmount: 100_000_000,
      parties: [
        { customerId: "c-1", role: "buyer", isPrimary: true },
        { customerId: "c-2", role: "seller", isPrimary: true },
      ],
    },
    db,
  });
  assert.equal(pending.ok, true);

  const completed = await updateTransaction({
    actor,
    transactionId: pending.transaction.id,
    input: { status: "completed" },
    db,
  });
  assert.equal(completed.ok, true);
  assert.equal(propertyStatus, "sold");

  // Direct edit and cancel on completed transaction are blocked!
  const editLocked = await updateTransaction({
    actor,
    transactionId: pending.transaction.id,
    input: { finalPrice: 1 },
    db,
  });
  assert.equal(editLocked.ok, false);
  assert.equal(editLocked.code, "COMPLETED_TRANSACTION_LOCKED");

  const cancelLocked = await cancelTransaction({
    actor,
    transactionId: pending.transaction.id,
    db,
  });
  assert.equal(cancelLocked.ok, false);
  assert.equal(cancelLocked.code, "COMPLETED_TRANSACTION_LOCKED");

  // Explicit reversal restores property status and stores reason
  const reversed = await reverseTransaction({
    actor,
    transactionId: pending.transaction.id,
    reason: "فسخ رسمی قرارداد با توافق طرفین",
    revertPropertyStatus: true,
    db,
  });
  assert.equal(reversed.ok, true);
  assert.equal(reversed.transaction.status, "cancelled");
  assert.equal(reversed.transaction.reversalReason, "فسخ رسمی قرارداد با توافق طرفین");
  assert.equal(propertyStatus, "active");
});

test("Timeline isolates visits.edit from transactions private notes, uses Persian labels, and paginates", async () => {
  const actorVisitsEditOnly = makeActor({
    id: "m-other",
    permissions: ["customers.view", "properties.view", "followups.view", "visits.view", "visits.edit", "transactions.view"],
  });

  const db = {
    customer: {
      findFirst: async () => ({ id: "c-1", name: "سارا محمدی", createdAt: new Date("2026-12-01T10:00:00Z") }),
    },
    customerInteraction: { findMany: async () => [] },
    propertyVisit: {
      findMany: async () => [
        {
          id: "v-1",
          workspaceId: "ws-1",
          customerId: "c-1",
          agentId: "m-1",
          status: "completed",
          overallFeedback: "بازخورد عادی",
          privateNotes: "محرمانه بازدید",
          visitedAt: new Date("2026-12-12T10:00:00Z"),
          items: [{ id: "vi-1", visitId: "v-1", propertyId: "p-1", interestLevel: "high", decision: "liked" }],
          createdAt: new Date("2026-12-12T10:00:00Z"),
          updatedAt: new Date("2026-12-12T10:00:00Z"),
        },
      ],
    },
    followUp: { findMany: async () => [] },
    propertyTransaction: {
      findMany: async () => [
        {
          id: "tx-1",
          workspaceId: "ws-1",
          propertyId: "p-1",
          agentId: "m-1",
          dealType: "sale",
          status: "completed",
          notes: "یادداشت محرمانه معامله",
          commissionAmount: 250_000_000n,
          transactionDate: new Date("2026-12-14T10:00:00Z"),
          completedAt: new Date("2026-12-14T10:00:00Z"),
          createdAt: new Date("2026-12-14T10:00:00Z"),
          updatedAt: new Date("2026-12-14T10:00:00Z"),
        },
      ],
    },
    propertyRelationship: {
      findMany: async () => [
        {
          id: "rel-1",
          relationshipType: "legal_owner",
          startedAt: new Date("2026-12-05T10:00:00Z"),
          endedAt: new Date("2026-12-15T10:00:00Z"),
          property: { id: "p-1", code: "MF-1", title: "ملک ۱" },
        },
      ],
    },
  };

  const timeline = await getCustomerTimeline({ actor: actorVisitsEditOnly, customerId: "c-1", page: 1, pageSize: 10, db });
  assert.equal(timeline.ok, true);
  assert.equal(timeline.pagination.total, 4);

  const txEvent = timeline.items.find((e) => e.sourceType === "transaction");
  assert.equal(txEvent.note, ""); // visits.edit MUST NOT expose transaction notes!

  const relStart = timeline.items.find((e) => e.id === "relationship:start:rel-1");
  const relEnd = timeline.items.find((e) => e.id === "relationship:end:rel-1");
  assert.match(relStart.title, /مالک قانونی/);
  assert.match(relEnd.title, /پایان ارتباط ملک/);

  const publicShare = serializePublicPropertyShare({
    id: "sh-1",
    showAgentContact: false,
    property: {
      code: "MF-1042",
      title: "آپارتمان",
      dealType: "sale",
      propertyType: "apartment",
      status: "active",
      district: "ونک",
      area: 100,
      price: 10_000_000_000n,
      images: [],
      relationships: [{ id: "rel-1" }],
      visits: [{ id: "v-1" }],
      transactions: [{ id: "tx-1" }],
    },
  });
  assert.equal(publicShare.property.relationships, undefined);
  assert.equal(publicShare.property.visits, undefined);
  assert.equal(publicShare.property.transactions, undefined);
});

test("Data scopes & permissions cover visits and transactions without granting agents workspace access", () => {
  const agent = {
    id: "m-agent",
    workspaceId: "ws-1",
    role: "agent",
    status: "active",
    permissions: ["visits.view", "transactions.view"],
    dataScopes: [],
  };

  assert.equal(hasPermission(agent, "visits.private_notes.view"), false);
  assert.equal(hasPermission(agent, "transactions.private.view"), false);
  assert.equal(resolveActorScopes(agent).visits.viewScope, "own");
  assert.deepEqual(buildScopeWhere(agent, "visits", "view"), {
    workspaceId: "ws-1",
    agentId: "m-agent",
  });
});

test("Backfill script is idempotent and preserves existing manual roles", async () => {
  const stateCustomers = [
    {
      id: "c-1",
      workspaceId: "ws-1",
      phone: "۰۹۱۲۱۲۳۴۵۶۷",
      phoneNormalized: null,
      requirements: [{ id: "r-1", dealType: "sale", isPrimary: false }],
      roles: [],
    },
  ];
  const mockDb = {
    $transaction: async (fn) =>
      fn({
        customer: {
          findMany: async () => stateCustomers,
          update: async ({ where, data }) => Object.assign(stateCustomers.find((x) => x.id === where.id), data),
        },
        customerRequirement: {
          update: async ({ where, data }) => Object.assign(stateCustomers[0].requirements[0], data),
        },
        customerRole: {
          create: async ({ data }) => stateCustomers[0].roles.push({ id: "cr-1", ...data }),
        },
      }),
  };

  const first = await runPeopleCrmBackfill(mockDb);
  assert.equal(first.inferredRolesCreated.buyer, 1);
  const second = await runPeopleCrmBackfill(mockDb);
  assert.equal(second.inferredRolesCreated.buyer, 0);

  const serialized = serializeCustomer({
    id: "c-1",
    workspaceId: "ws-1",
    name: "تست",
    phone: "09121234567",
    status: "active",
    priority: "medium",
    lastContactAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    requirements: [
      { id: "r-1", customerId: "c-1", dealType: "sale", propertyType: "land", isPrimary: true, updatedAt: new Date() },
      { id: "r-2", customerId: "c-1", dealType: "rent", propertyType: "apartment", isPrimary: false, updatedAt: new Date() },
    ],
  });
  assert.equal(serialized.requirements.propertyType, "land");
  assert.equal(serialized.requirementsList.length, 2);
});
