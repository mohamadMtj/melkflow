import test from "node:test";
import assert from "node:assert/strict";
import {
  archiveCustomer,
  createCustomer,
  listCustomers,
  restoreCustomer,
} from "../../src/lib/services/customer-service.js";
import { createCustomerInteraction } from "../../src/lib/services/interaction-service.js";
import {
  createFollowUp,
  updateFollowUp,
} from "../../src/lib/services/followup-service.js";

function makeActor({
  id = "m-1",
  workspaceId = "ws-1",
  role = "agent",
  custView = "own",
  custManage = "own",
  fuView = "own",
  fuManage = "own",
} = {}) {
  return {
    id,
    workspaceId,
    role,
    status: "active",
    permissions: [
      "customers.view",
      "customers.create",
      "customers.edit",
      "customers.delete",
      "customers.interactions.create",
      "followups.view",
      "followups.create",
      "followups.edit",
    ],
    dataScopes: [
      { resource: "customers", viewScope: custView, manageScope: custManage },
      { resource: "customerInteractions", viewScope: "own", manageScope: "own" },
      { resource: "followups", viewScope: fuView, manageScope: fuManage },
    ],
  };
}

test("Customer create persists nested BigInt requirements and list excludes archived by default", async () => {
  const capturedWhere = [];
  const db = {
    $transaction: async (fn) =>
      fn({
        customer: {
          create: async ({ data }) => ({
            id: "c-1",
            ...data,
            requirements: {
              id: "r-1",
              customerId: "c-1",
              ...data.requirements.create,
              updatedAt: new Date(),
            },
            interactions: [],
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        },
        activityLog: { create: async () => ({}) },
      }),
    customer: {
      count: async ({ where }) => {
        capturedWhere.push(where);
        return 0;
      },
      findMany: async () => [],
    },
  };

  const created = await createCustomer({
    actor: makeActor(),
    input: {
      name: "سارا محمدی",
      phone: "09121112233",
      requirements: {
        dealType: "sale",
        propertyType: "apartment",
        budgetMax: 14_000_000_000,
        locations: ["ونک"],
      },
    },
    db,
  });

  assert.equal(created.ok, true);
  assert.equal(created.customer.requirements.budgetMax, 14_000_000_000);
  assert.equal(typeof created.customer.requirements.budgetMax, "number");

  await listCustomers({ actor: makeActor(), db });
  assert.deepEqual(capturedWhere[0], {
    workspaceId: "ws-1",
    agentId: "m-1",
    archivedAt: null,
  });
});

test("Customer archive & restore preserve record without hard deletion", async () => {
  let state = { id: "c-1", name: "مشتری تست", archivedAt: null };
  const db = {
    customer: {
      findFirst: async () => state,
    },
    $transaction: async (fn) =>
      fn({
        customer: {
          update: async ({ data }) => {
            state = { ...state, ...data };
            return {
              ...state,
              workspaceId: "ws-1",
              phone: "09121112233",
              status: "active",
              priority: "high",
              createdAt: new Date(),
              updatedAt: new Date(),
              lastContactAt: new Date(),
            };
          },
        },
        activityLog: { create: async () => ({}) },
      }),
  };

  const archived = await archiveCustomer({ actor: makeActor(), customerId: "c-1", db });
  assert.equal(archived.ok, true);
  assert.ok(archived.customer.archivedAt);

  const restored = await restoreCustomer({ actor: makeActor(), customerId: "c-1", db });
  assert.equal(restored.ok, true);
  assert.equal(restored.customer.archivedAt, null);
});

test("Proposal deduplication blocks duplicate property proposals with 409", async () => {
  const db = {
    customer: {
      findFirst: async () => ({ id: "c-1", name: "مشتری ۱", archivedAt: null }),
    },
    property: {
      findFirst: async ({ where }) =>
        where.workspaceId === "ws-1" && where.id === "p-1"
          ? { id: "p-1", title: "آپارتمان ۱", code: "MF-1042" }
          : null,
    },
    customerInteraction: {
      findFirst: async () => ({ id: "i-existing" }),
    },
  };

  const dup = await createCustomerInteraction({
    actor: makeActor(),
    customerId: "c-1",
    input: { type: "proposal", title: "پیشنهاد ملک", propertyId: "p-1" },
    db,
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.status, 409);
  assert.equal(dup.code, "ALREADY_PROPOSED");

  // Cross-workspace property rejected
  const crossProp = await createCustomerInteraction({
    actor: makeActor(),
    customerId: "c-1",
    input: { type: "proposal", title: "پیشنهاد ملک", propertyId: "p-ws2" },
    db,
  });
  assert.equal(crossProp.ok, false);
  assert.equal(crossProp.status, 400);
  assert.equal(crossProp.code, "INVALID_PROPERTY");
});

test("FollowUp rejects cross-workspace customer, unauthorized assignee, and tracks done/pending", async () => {
  const db = {
    customer: {
      findFirst: async ({ where }) =>
        where.workspaceId === "ws-1" && where.id === "c-1" ? { id: "c-1", name: "مشتری ۱" } : null,
    },
    property: { findFirst: async () => null },
    workspaceMember: { findFirst: async () => null },
    followUp: {
      findFirst: async () => ({ id: "f-1", title: "تماس", status: "pending" }),
    },
    $transaction: async (fn) =>
      fn({
        followUp: {
          update: async ({ data }) => ({
            id: "f-1",
            workspaceId: "ws-1",
            customerId: "c-1",
            title: "تماس",
            type: "call",
            priority: "medium",
            dueDate: "2026-12-20",
            dueTime: "10:00",
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        },
        activityLog: { create: async () => ({}) },
      }),
  };

  // Cross-workspace customer rejected
  const crossCust = await createFollowUp({
    actor: makeActor(),
    input: { title: "تماس", customerId: "c-ws2", dueDate: "2026-12-20" },
    db,
  });
  assert.equal(crossCust.ok, false);
  assert.equal(crossCust.status, 400);
  assert.equal(crossCust.code, "INVALID_CUSTOMER");

  // Agent with own manageScope cannot assign followup to another consultant
  const forbiddenAssign = await createFollowUp({
    actor: makeActor({ fuManage: "own" }),
    input: { title: "تماس", customerId: "c-1", assigneeId: "m-2", dueDate: "2026-12-20" },
    db,
  });
  assert.equal(forbiddenAssign.ok, false);
  assert.equal(forbiddenAssign.status, 403);

  // Completing sets completedAt
  const doneRes = await updateFollowUp({
    actor: makeActor(),
    followupId: "f-1",
    input: { status: "done" },
    db,
  });
  assert.equal(doneRes.ok, true);
  assert.ok(doneRes.followup.completedAt);
});
