import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PrismaClient } from "@prisma/client";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, "..");

// Resolve `@/*` imports used by `src/data/*` without altering any source files.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const targetPath = path.join(PROJECT_ROOT, "src", specifier.slice(2));
      const resolvedPath = fs.existsSync(targetPath)
        ? targetPath
        : fs.existsSync(`${targetPath}.js`)
          ? `${targetPath}.js`
          : targetPath;
      return nextResolve(pathToFileURL(resolvedPath).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { createMockProperties } = await import("../src/data/properties.js");
const { createMockCustomers } = await import("../src/data/customers.js");
const { createMockFollowups } = await import("../src/data/followups.js");
const { createMockTeam } = await import("../src/data/team.js");
const { createMockActivities } = await import("../src/data/activities.js");

const prisma = new PrismaClient();

function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function normalizeName(value) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function verifyLegacyImages(properties) {
  const missing = [];
  const checked = new Set();

  for (const prop of properties) {
    for (const imgPath of prop.images || []) {
      if (checked.has(imgPath)) continue;
      checked.add(imgPath);
      const relative = imgPath.replace(/^\/+/, "");
      const fullPath = path.join(PROJECT_ROOT, "public", relative);
      if (!fs.existsSync(fullPath)) {
        missing.push(imgPath);
      }
    }
  }

  return { checkedCount: checked.size, missing };
}

function buildMemberMapping(legacyTeam, realMembers) {
  const mapping = new Map();
  const unresolved = [];

  for (const legacyUser of legacyTeam) {
    const legacyEmail = normalizeEmail(legacyUser.email);
    const legacyName = normalizeName(legacyUser.name);

    const emailMatches = realMembers.filter(
      (m) => m.status === "active" && normalizeEmail(m.user?.email) === legacyEmail,
    );

    if (emailMatches.length === 1) {
      mapping.set(legacyUser.id, emailMatches[0].id);
      continue;
    }

    const nameMatches = realMembers.filter(
      (m) => m.status === "active" && normalizeName(m.user?.name) === legacyName,
    );

    if (nameMatches.length === 1) {
      mapping.set(legacyUser.id, nameMatches[0].id);
      continue;
    }

    mapping.set(legacyUser.id, null);
    unresolved.push({
      legacyId: legacyUser.id,
      legacyName: legacyUser.name,
      legacyEmail: legacyUser.email,
      legacyRole: legacyUser.role,
      reason: "No unambiguous active workspace member match by email or full name",
    });
  }

  return { mapping, unresolved };
}

async function main() {
  const legacyProperties = createMockProperties();
  const legacyCustomers = createMockCustomers();
  const legacyFollowups = createMockFollowups();
  const legacyTeam = createMockTeam();
  const legacyActivities = createMockActivities();

  const legacyInteractionCount = legacyCustomers.reduce(
    (sum, c) => sum + (Array.isArray(c.interactions) ? c.interactions.length : 0),
    0,
  );

  // 1. Verify all image files exist on disk before touching DB.
  const imageCheck = verifyLegacyImages(legacyProperties);
  if (imageCheck.missing.length > 0) {
    throw new Error(`Missing image files in public/: ${imageCheck.missing.join(", ")}`);
  }

  // 2. Resolve target workspace unambiguously.
  const workspaces = await prisma.workspace.findMany({
    include: {
      members: {
        include: {
          user: { select: { id: true, name: true, email: true, isActive: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  if (workspaces.length === 0) {
    throw new Error("No workspace found in database. Initialize a workspace first.");
  }

  const targetWorkspaceId = process.env.TARGET_WORKSPACE_ID?.trim();
  const workspace = targetWorkspaceId
    ? workspaces.find((w) => w.id === targetWorkspaceId)
    : workspaces.length === 1
      ? workspaces[0]
      : null;

  if (!workspace) {
    throw new Error(
      "Multiple workspaces exist; set TARGET_WORKSPACE_ID to choose the target workspace safely.",
    );
  }

  const { mapping: memberMap, unresolved: unresolvedMembers } = buildMemberMapping(
    legacyTeam,
    workspace.members,
  );

  const summary = {
    workspace: { id: workspace.id, name: workspace.name },
    legacyCounts: {
      properties: legacyProperties.length,
      customers: legacyCustomers.length,
      interactions: legacyInteractionCount,
      followups: legacyFollowups.length,
      teamNotImported: legacyTeam.length,
      activitiesNotImported: legacyActivities.length,
    },
    imagesVerified: imageCheck.checkedCount,
    created: {
      properties: 0,
      propertyImages: 0,
      customers: 0,
      customerRequirements: 0,
      interactions: 0,
      followups: 0,
    },
    skipped: {
      properties: 0,
      customers: 0,
      interactions: 0,
      followups: 0,
    },
    unresolvedOwnership: {
      members: unresolvedMembers,
      propertiesWithNullAgent: 0,
      customersWithNullAgent: 0,
      interactionsWithNullActor: 0,
      followupsWithNullAssignee: 0,
    },
  };

  await prisma.$transaction(async (tx) => {
    const propertyIdMap = new Map();
    const customerIdMap = new Map();

    // A. Properties & PropertyImages
    for (const item of legacyProperties) {
      const existing = await tx.property.findUnique({
        where: {
          workspaceId_code: {
            workspaceId: workspace.id,
            code: item.code,
          },
        },
        select: { id: true },
      });

      if (existing) {
        propertyIdMap.set(item.id, existing.id);
        summary.skipped.properties += 1;
        continue;
      }

      const resolvedAgentId = item.agentId ? (memberMap.get(item.agentId) ?? null) : null;
      if (item.agentId && !resolvedAgentId) {
        summary.unresolvedOwnership.propertiesWithNullAgent += 1;
      }

      const created = await tx.property.create({
        data: {
          workspaceId: workspace.id,
          agentId: resolvedAgentId,
          code: item.code,
          title: item.title,
          description: item.description || "",
          dealType: item.dealType,
          propertyType: item.propertyType,
          status: item.status,
          city: item.city || "تهران",
          district: item.district,
          address: item.address || "",
          area: item.area,
          landArea: item.landArea ?? null,
          bedrooms: item.bedrooms ?? 0,
          bathrooms: item.bathrooms ?? 0,
          yearBuilt: item.yearBuilt ?? null,
          floor: item.floor ?? null,
          totalFloors: item.totalFloors ?? null,
          parking: item.parking ?? 0,
          hasElevator: Boolean(item.hasElevator),
          hasStorage: Boolean(item.hasStorage),
          price: item.price !== null && item.price !== undefined ? BigInt(item.price) : null,
          deposit: item.deposit !== null && item.deposit !== undefined ? BigInt(item.deposit) : null,
          monthlyRent:
            item.monthlyRent !== null && item.monthlyRent !== undefined
              ? BigInt(item.monthlyRent)
              : null,
          amenities: Array.isArray(item.amenities) ? item.amenities : [],
          viewsCount: item.views ?? 0,
          inquiriesCount: item.inquiries ?? 0,
          createdAt: item.createdAt ? new Date(item.createdAt) : new Date(),
          images: {
            create: (item.images || []).map((url, idx) => ({
              url,
              sortOrder: idx,
            })),
          },
        },
        select: { id: true, _count: { select: { images: true } } },
      });

      propertyIdMap.set(item.id, created.id);
      summary.created.properties += 1;
      summary.created.propertyImages += created._count.images;
    }

    // B. Customers & CustomerRequirements
    for (const item of legacyCustomers) {
      const existing = await tx.customer.findFirst({
        where: {
          workspaceId: workspace.id,
          OR: [
            { phone: item.phone },
            ...(item.email ? [{ email: item.email }] : []),
          ],
        },
        select: { id: true },
      });

      if (existing) {
        customerIdMap.set(item.id, existing.id);
        summary.skipped.customers += 1;
        continue;
      }

      const resolvedAgentId = item.agentId ? (memberMap.get(item.agentId) ?? null) : null;
      if (item.agentId && !resolvedAgentId) {
        summary.unresolvedOwnership.customersWithNullAgent += 1;
      }

      const req = item.requirements;
      const created = await tx.customer.create({
        data: {
          workspaceId: workspace.id,
          agentId: resolvedAgentId,
          name: item.name,
          phone: item.phone,
          email: item.email || null,
          status: item.status,
          priority: item.priority,
          source: item.source || "ثبت دستی",
          tags: Array.isArray(item.tags) ? item.tags : [],
          notes: item.notes || "",
          lastContactAt: item.lastContact ? new Date(item.lastContact) : new Date(),
          createdAt: item.createdAt ? new Date(item.createdAt) : new Date(),
          ...(req
            ? {
                requirements: {
                  create: {
                    dealType: req.dealType,
                    propertyType: req.propertyType,
                    budgetMax:
                      req.budgetMax !== null && req.budgetMax !== undefined
                        ? BigInt(req.budgetMax)
                        : null,
                    depositMax:
                      req.depositMax !== null && req.depositMax !== undefined
                        ? BigInt(req.depositMax)
                        : null,
                    monthlyRentMax:
                      req.monthlyRentMax !== null && req.monthlyRentMax !== undefined
                        ? BigInt(req.monthlyRentMax)
                        : null,
                    locations: Array.isArray(req.locations) ? req.locations : [],
                    minArea: req.minArea ?? 0,
                    minBedrooms: req.minBedrooms ?? 0,
                    mustHave: Array.isArray(req.mustHave) ? req.mustHave : [],
                    note: req.note || "",
                  },
                },
              }
            : {}),
        },
        select: { id: true, requirements: { select: { id: true } } },
      });

      customerIdMap.set(item.id, created.id);
      summary.created.customers += 1;
      if (created.requirements) {
        summary.created.customerRequirements += 1;
      }
    }

    // C. CustomerInteractions
    for (const cust of legacyCustomers) {
      const realCustomerId = customerIdMap.get(cust.id);
      if (!realCustomerId) continue;

      for (const inter of cust.interactions || []) {
        const realPropertyId = inter.propertyId
          ? (propertyIdMap.get(inter.propertyId) ?? null)
          : null;

        const existing = await tx.customerInteraction.findFirst({
          where: {
            workspaceId: workspace.id,
            customerId: realCustomerId,
            propertyId: realPropertyId,
            type: inter.type,
            title: inter.title,
          },
          select: { id: true },
        });

        if (existing) {
          summary.skipped.interactions += 1;
          continue;
        }

        const resolvedActorId = inter.by ? (memberMap.get(inter.by) ?? null) : null;
        if (inter.by && !resolvedActorId) {
          summary.unresolvedOwnership.interactionsWithNullActor += 1;
        }

        await tx.customerInteraction.create({
          data: {
            workspaceId: workspace.id,
            customerId: realCustomerId,
            propertyId: realPropertyId,
            actorId: resolvedActorId,
            type: inter.type,
            title: inter.title,
            note: inter.note || "",
            createdAt: inter.at ? new Date(inter.at) : new Date(),
          },
        });

        summary.created.interactions += 1;
      }
    }

    // D. FollowUps
    for (const fu of legacyFollowups) {
      const realCustomerId = customerIdMap.get(fu.customerId);
      if (!realCustomerId) {
        throw new Error(`Missing mapped customerId for legacy follow-up ${fu.id} (${fu.customerId})`);
      }

      const realPropertyId = fu.propertyId ? (propertyIdMap.get(fu.propertyId) ?? null) : null;

      const existing = await tx.followUp.findFirst({
        where: {
          workspaceId: workspace.id,
          customerId: realCustomerId,
          propertyId: realPropertyId,
          type: fu.type,
          title: fu.title,
          dueTime: fu.dueTime || "10:00",
        },
        select: { id: true },
      });

      if (existing) {
        summary.skipped.followups += 1;
        continue;
      }

      const resolvedAssigneeId = fu.assigneeId ? (memberMap.get(fu.assigneeId) ?? null) : null;
      if (fu.assigneeId && !resolvedAssigneeId) {
        summary.unresolvedOwnership.followupsWithNullAssignee += 1;
      }

      await tx.followUp.create({
        data: {
          workspaceId: workspace.id,
          customerId: realCustomerId,
          propertyId: realPropertyId,
          assigneeId: resolvedAssigneeId,
          title: fu.title,
          type: fu.type,
          priority: fu.priority,
          status: fu.status,
          dueDate: fu.dueDate,
          dueTime: fu.dueTime || "10:00",
          note: fu.note || "",
          completedAt: fu.completedAt ? new Date(fu.completedAt) : null,
          createdAt: fu.createdAt ? new Date(fu.createdAt) : new Date(),
        },
      });

      summary.created.followups += 1;
    }
  });

  console.log(JSON.stringify(summary, null, 2));
}

main()
  .catch((error) => {
    console.error("Legacy import failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
