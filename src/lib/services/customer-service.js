import { prisma } from "../db/prisma.js";
import { buildScopeWhere, hasPermission } from "../auth/permissions.js";
import { normalizePhoneDigits } from "../phone.js";
import {
  buildPaginationMeta,
  canViewCustomerContact,
  canViewTransactionPrivate,
  canViewVisitPrivateNotes,
  resolveAssignableMember,
  serializeCustomer,
  serializeFollowUp,
  serializeInteraction,
  serializePropertyRelationship,
  serializeRequirement,
  serializeTransaction,
  serializeVisit,
  toBigIntOrNull,
} from "./crm-helpers.js";

const RELATIONSHIP_TYPE_LABELS_FA = {
  legal_owner: "مالک قانونی",
  seller: "فروشنده",
  landlord: "موجر",
  representative: "نماینده قانونی",
  agency_listing: "سپرده‌گذاری آژانس",
};

const ROLE_LABELS_FA = {
  buyer: "خریدار",
  seller: "فروشنده",
  tenant: "مستأجر",
};

const AGENT_SELECT = {
  id: true,
  title: true,
  role: true,
  status: true,
  user: { select: { name: true, phone: true } },
};

function buildRequirementsPayload(req) {
  if (!req) return null;
  const dealType = req.dealType;
  return {
    title: req.title || "",
    isPrimary: Boolean(req.isPrimary),
    dealType,
    propertyType: req.propertyType,
    budgetMax: dealType === "sale" ? toBigIntOrNull(req.budgetMax) : null,
    depositMax: dealType === "rent" ? toBigIntOrNull(req.depositMax) : null,
    monthlyRentMax: dealType === "rent" ? toBigIntOrNull(req.monthlyRentMax) : null,
    locations: Array.isArray(req.locations) ? req.locations : [],
    minArea: Number.isFinite(Number(req.minArea)) ? Math.max(0, Math.trunc(Number(req.minArea))) : 0,
    minBedrooms: Number.isFinite(Number(req.minBedrooms))
      ? Math.max(0, Math.trunc(Number(req.minBedrooms)))
      : 0,
    mustHave: Array.isArray(req.mustHave) ? req.mustHave : [],
    note: req.note || "",
  };
}

export async function listCustomers({
  actor,
  filters = {},
  page = 1,
  pageSize = 20,
  db = prisma,
}) {
  const where = {
    ...buildScopeWhere(actor, "customers", "view"),
  };

  if (filters.includeArchived) {
    // Include both active and archived customers when explicitly requested.
  } else if (filters.archivedOnly) {
    where.archivedAt = { not: null };
  } else {
    where.archivedAt = null;
  }

  if (filters.status) where.status = filters.status;
  if (filters.priority) where.priority = filters.priority;
  if (filters.dealType) {
    where.requirements = { some: { dealType: filters.dealType } };
  }
  if (filters.role) {
    where.roles = { some: { role: filters.role } };
  }

  if (filters.q) {
    const q = String(filters.q).trim();
    const qDigits = normalizePhoneDigits(q);
    if (q) {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { phone: { contains: q, mode: "insensitive" } },
            ...(qDigits ? [{ phoneNormalized: { contains: qDigits } }] : []),
            {
              extraPhones: {
                some: {
                  OR: [
                    { phone: { contains: q, mode: "insensitive" } },
                    ...(qDigits ? [{ phoneNormalized: { contains: qDigits } }] : []),
                  ],
                },
              },
            },
            { email: { contains: q, mode: "insensitive" } },
            { notes: { contains: q, mode: "insensitive" } },
            { requirements: { some: { note: { contains: q, mode: "insensitive" } } } },
          ],
        },
      ];
    }
  }

  const skip = (page - 1) * pageSize;
  const [total, rows] = await Promise.all([
    db.customer.count({ where }),
    db.customer.findMany({
      where,
      include: {
        agent: { select: AGENT_SELECT },
        roles: { orderBy: { createdAt: "asc" } },
        extraPhones: { orderBy: { createdAt: "asc" } },
        requirements: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
      },
      orderBy: [{ lastContactAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: pageSize,
    }),
  ]);

  return {
    items: rows.map(serializeCustomer),
    pagination: buildPaginationMeta({ page, pageSize, total }),
  };
}

export async function getCustomerById({ actor, customerId, db = prisma }) {
  const interactionScopeWhere = buildScopeWhere(actor, "customerInteractions", "view");
  const row = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "view"),
    },
    include: {
      agent: { select: AGENT_SELECT },
      roles: { orderBy: { createdAt: "asc" } },
      extraPhones: { orderBy: { createdAt: "asc" } },
      requirements: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
      interactions: {
        where: interactionScopeWhere,
        orderBy: { createdAt: "desc" },
        include: {
          actor: { select: AGENT_SELECT },
          property: {
            select: { id: true, code: true, title: true, district: true },
          },
        },
      },
    },
  });

  if (!row) {
    return { ok: false, status: 404, code: "NOT_FOUND", error: "پرونده مشتری یافت نشد." };
  }

  return { ok: true, customer: serializeCustomer(row) };
}

export async function createCustomer({ actor, input, db = prisma }) {
  const assignee = await resolveAssignableMember({
    db,
    actor,
    resource: "customers",
    requestedMemberId: input.agentId,
  });
  if (!assignee.ok) return assignee;

  const requirementsData = buildRequirementsPayload(
    input.requirements ? { ...input.requirements, isPrimary: true } : null,
  );
  let requirementsListData = null;
  if (Array.isArray(input.requirementsList) && input.requirementsList.length > 0) {
    const requestedPrimaryIdx = input.requirementsList.findIndex((r) => Boolean(r.isPrimary));
    const primaryIdx = requestedPrimaryIdx >= 0 ? requestedPrimaryIdx : 0;
    requirementsListData = input.requirementsList
      .map((req, index) => buildRequirementsPayload({ ...req, isPrimary: index === primaryIdx }))
      .filter(Boolean);
  }

  const uniqueRoles = Array.isArray(input.roles) ? [...new Set(input.roles)] : [];
  const extraPhonesData = Array.isArray(input.extraPhones)
    ? input.extraPhones
        .map((item) => ({
          phone: String(item.phone || "").trim(),
          phoneNormalized: normalizePhoneDigits(item.phone),
          label: String(item.label || "").trim(),
          notes: String(item.notes || "").trim(),
        }))
        .filter((item) => item.phone && item.phoneNormalized)
    : [];

  const phoneNormalized = normalizePhoneDigits(input.phone) || null;

  const created = await db.$transaction(async (tx) => {
    const customer = await tx.customer.create({
      data: {
        workspaceId: actor.workspaceId,
        agentId: assignee.memberId,
        name: input.name,
        phone: input.phone,
        ...(phoneNormalized ? { phoneNormalized } : {}),
        email: input.email || null,
        status: input.status || "active",
        priority: input.priority || "medium",
        source: input.source || "ثبت دستی",
        tags: Array.isArray(input.tags) ? input.tags : [],
        notes: input.notes || "",
        lastContactAt: new Date(),
        ...(requirementsListData?.length
          ? { requirements: { create: requirementsListData } }
          : requirementsData
            ? { requirements: { create: requirementsData } }
            : {}),
        ...(uniqueRoles.length
          ? {
              roles: {
                create: uniqueRoles.map((role) => ({
                  role,
                  source: "manual",
                })),
              },
            }
          : {}),
        ...(extraPhonesData.length ? { extraPhones: { create: extraPhonesData } } : {}),
      },
      include: {
        agent: { select: AGENT_SELECT },
        roles: { orderBy: { createdAt: "asc" } },
        extraPhones: { orderBy: { createdAt: "asc" } },
        requirements: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
        interactions: {
          orderBy: { createdAt: "desc" },
          include: {
            actor: { select: AGENT_SELECT },
            property: { select: { id: true, code: true, title: true, district: true } },
          },
        },
      },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "customer",
        title: "مشتری جدید اضافه شد",
        description: `${customer.name} به فهرست مشتریان اضافه شد.`,
        targetType: "customer",
        targetId: customer.id,
      },
    });

    return customer;
  });

  return { ok: true, customer: serializeCustomer(created) };
}

export async function updateCustomer({ actor, customerId, input, db = prisma }) {
  const existing = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "manage"),
    },
    select: {
      id: true,
      name: true,
      requirements: {
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
        take: 1,
        select: { id: true, dealType: true, propertyType: true },
      },
    },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پرونده مشتری یافت نشد یا مجوز ویرایش آن را ندارید.",
    };
  }

  let nextAgentId;
  if (input.agentId !== undefined) {
    const assignee = await resolveAssignableMember({
      db,
      actor,
      resource: "customers",
      requestedMemberId: input.agentId,
    });
    if (!assignee.ok) return assignee;
    nextAgentId = assignee.memberId;
  }

  const data = {};
  for (const field of ["name", "phone", "email", "status", "priority", "source", "tags", "notes"]) {
    if (input[field] !== undefined) {
      data[field] = field === "email" ? input[field] || null : input[field];
    }
  }
  if (input.phone !== undefined) {
    data.phoneNormalized = normalizePhoneDigits(input.phone) || null;
  }
  if (nextAgentId !== undefined) data.agentId = nextAgentId;

  const updated = await db.$transaction(async (tx) => {
    if (input.requirements) {
      const primaryReq = existing.requirements?.[0] || null;
      const reqPayload = buildRequirementsPayload({
        dealType: input.requirements.dealType ?? primaryReq?.dealType ?? "sale",
        propertyType: input.requirements.propertyType ?? primaryReq?.propertyType ?? "apartment",
        ...input.requirements,
        isPrimary: true,
      });
      if (primaryReq) {
        await tx.customerRequirement.update({
          where: { id: primaryReq.id },
          data: reqPayload,
        });
      } else {
        await tx.customerRequirement.create({
          data: {
            customerId: existing.id,
            ...reqPayload,
          },
        });
      }
    }

    if (Array.isArray(input.roles)) {
      const uniqueRoles = [...new Set(input.roles)];
      const confirmedSet = new Set(Array.isArray(input.confirmedRoles) ? input.confirmedRoles : []);
      const existingRoles = await tx.customerRole.findMany({
        where: { customerId: existing.id, workspaceId: actor.workspaceId },
      });
      const existingByRole = new Map(existingRoles.map((r) => [r.role, r]));
      const removed = existingRoles.filter((r) => !uniqueRoles.includes(r.role));

      if (removed.length > 0) {
        await tx.customerRole.deleteMany({
          where: {
            customerId: existing.id,
            workspaceId: actor.workspaceId,
            role: { in: removed.map((r) => r.role) },
          },
        });
      }

      for (const role of uniqueRoles) {
        const prev = existingByRole.get(role);
        if (!prev) {
          await tx.customerRole.create({
            data: {
              workspaceId: actor.workspaceId,
              customerId: existing.id,
              role,
              source: "manual",
            },
          });
        } else if (prev.source === "inferred" && confirmedSet.has(role)) {
          await tx.customerRole.update({
            where: { id: prev.id },
            data: { source: "manual" },
          });
        }
      }

      if (removed.length > 0) {
        const removedDesc = removed
          .map((r) => `${ROLE_LABELS_FA[r.role] || r.role} (${r.source})`)
          .join("، ");
        await tx.activityLog.create({
          data: {
            workspaceId: actor.workspaceId,
            actorId: actor.id,
            type: "customer",
            title: "نقش‌های شخص اصلاح شد",
            description: `نقش‌های حذف‌شده برای «${existing.name}»: ${removedDesc}`,
            targetType: "customer",
            targetId: existing.id,
          },
        });
      }
    }

    const row = await tx.customer.update({
      where: { id: existing.id },
      data,
      include: {
        agent: { select: AGENT_SELECT },
        roles: { orderBy: { createdAt: "asc" } },
        extraPhones: { orderBy: { createdAt: "asc" } },
        requirements: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
      },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "customer",
        title: "اطلاعات مشتری ویرایش شد",
        description: `پرونده «${row.name}» به‌روزرسانی شد.`,
        targetType: "customer",
        targetId: row.id,
      },
    });

    return row;
  });

  return { ok: true, customer: serializeCustomer(updated) };
}

export async function archiveCustomer({ actor, customerId, db = prisma }) {
  const existing = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "manage"),
    },
    select: { id: true, name: true, archivedAt: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پرونده مشتری یافت نشد یا مجوز بایگانی آن را ندارید.",
    };
  }

  if (existing.archivedAt) {
    const full = await db.customer.findFirst({
      where: { id: existing.id, workspaceId: actor.workspaceId },
      include: { agent: { select: AGENT_SELECT }, requirements: true },
    });
    return { ok: true, alreadyArchived: true, customer: serializeCustomer(full) };
  }

  const archived = await db.$transaction(async (tx) => {
    const row = await tx.customer.update({
      where: { id: existing.id },
      data: { archivedAt: new Date() },
      include: { agent: { select: AGENT_SELECT }, requirements: true },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "customer",
        title: "پرونده مشتری بایگانی شد",
        description: `پرونده «${row.name}» با حفظ تاریخچه بایگانی شد.`,
        targetType: "customer",
        targetId: row.id,
      },
    });

    return row;
  });

  return { ok: true, customer: serializeCustomer(archived) };
}

export async function restoreCustomer({ actor, customerId, db = prisma }) {
  const existing = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "manage"),
    },
    select: { id: true, name: true, archivedAt: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پرونده مشتری یافت نشد یا مجوز بازیابی آن را ندارید.",
    };
  }

  const restored = await db.$transaction(async (tx) => {
    const row = await tx.customer.update({
      where: { id: existing.id },
      data: { archivedAt: null },
      include: { agent: { select: AGENT_SELECT }, requirements: true },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "customer",
        title: "پرونده مشتری بازیابی شد",
        description: `پرونده «${row.name}» از بایگانی خارج شد.`,
        targetType: "customer",
        targetId: row.id,
      },
    });

    return row;
  });

  return { ok: true, customer: serializeCustomer(restored) };
}

export async function findDuplicatePhones({ actor, phone, excludeCustomerId = null, db = prisma }) {
  const normalized = normalizePhoneDigits(phone);
  if (!normalized || normalized.length < 7) {
    return { ok: true, normalized: normalized || "", matches: [] };
  }

  const scopeWhere = buildScopeWhere(actor, "customers", "view");
  const rows = await db.customer.findMany({
    where: {
      ...scopeWhere,
      ...(excludeCustomerId ? { id: { not: excludeCustomerId } } : {}),
      OR: [
        { phoneNormalized: normalized },
        { phone: String(phone).trim() },
        { extraPhones: { some: { phoneNormalized: normalized } } },
      ],
    },
    select: {
      id: true,
      name: true,
      phone: true,
      status: true,
      archivedAt: true,
      roles: { select: { role: true, source: true } },
    },
    take: 10,
  });

  return {
    ok: true,
    normalized,
    matches: rows.map((row) => ({
      id: row.id,
      name: row.name,
      phone: row.phone,
      status: row.status,
      archivedAt: row.archivedAt instanceof Date ? row.archivedAt.toISOString() : row.archivedAt || null,
      roles: row.roles,
    })),
  };
}

export async function setCustomerRoles({
  actor,
  customerId,
  roles,
  confirmedRoles = [],
  db = prisma,
}) {
  const existing = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "manage"),
    },
    select: { id: true, name: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پرونده شخص یافت نشد یا مجوز ویرایش نقش‌های آن را ندارید.",
    };
  }

  const uniqueRoles = [...new Set(roles)];
  const confirmedSet = new Set(Array.isArray(confirmedRoles) ? confirmedRoles : []);

  const updatedRoles = await db.$transaction(async (tx) => {
    const existingRoles = await tx.customerRole.findMany({
      where: { customerId: existing.id, workspaceId: actor.workspaceId },
      orderBy: { createdAt: "asc" },
    });
    const existingByRole = new Map(existingRoles.map((r) => [r.role, r]));
    const removed = existingRoles.filter((r) => !uniqueRoles.includes(r.role));
    const confirmedNow = [];

    if (removed.length > 0) {
      await tx.customerRole.deleteMany({
        where: {
          customerId: existing.id,
          workspaceId: actor.workspaceId,
          role: { in: removed.map((r) => r.role) },
        },
      });
    }

    for (const role of uniqueRoles) {
      const prev = existingByRole.get(role);
      if (!prev) {
        await tx.customerRole.create({
          data: {
            workspaceId: actor.workspaceId,
            customerId: existing.id,
            role,
            source: "manual",
          },
        });
      } else if (prev.source === "inferred" && confirmedSet.has(role)) {
        await tx.customerRole.update({
          where: { id: prev.id },
          data: { source: "manual" },
        });
        confirmedNow.push(role);
      }
    }

    const details = [];
    if (removed.length > 0) {
      details.push(
        `حذف‌شده: ${removed.map((r) => `${ROLE_LABELS_FA[r.role] || r.role} (${r.source})`).join("، ")}`,
      );
    }
    if (confirmedNow.length > 0) {
      details.push(`تأیید‌شده: ${confirmedNow.map((r) => ROLE_LABELS_FA[r] || r).join("، ")}`);
    }

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "customer",
        title: "نقش‌های شخص به‌روزرسانی شد",
        description:
          details.length > 0
            ? `نقش‌های «${existing.name}» به‌روزرسانی شد. ${details.join(" | ")}`
            : `نقش‌های «${existing.name}» به‌روزرسانی شد.`,
        targetType: "customer",
        targetId: existing.id,
      },
    });

    return tx.customerRole.findMany({
      where: { customerId: existing.id, workspaceId: actor.workspaceId },
      orderBy: { createdAt: "asc" },
    });
  });

  return { ok: true, roles: updatedRoles };
}

export async function addCustomerPhone({ actor, customerId, input, db = prisma }) {
  const existing = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "manage"),
    },
    select: { id: true, name: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پرونده شخص یافت نشد یا مجوز افزودن شماره را ندارید.",
    };
  }

  const phoneNormalized = normalizePhoneDigits(input.phone);
  if (!phoneNormalized || phoneNormalized.length < 7) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_PHONE",
      error: "شماره تماس معتبر نیست.",
    };
  }

  const created = await db.customerPhone.create({
    data: {
      workspaceId: actor.workspaceId,
      customerId: existing.id,
      phone: input.phone.trim(),
      phoneNormalized,
      label: (input.label || "").trim(),
      notes: (input.notes || "").trim(),
    },
  });

  const duplicates = await findDuplicatePhones({
    actor,
    phone: input.phone,
    excludeCustomerId: existing.id,
    db,
  });

  return {
    ok: true,
    phone: created,
    duplicateWarning: duplicates.matches.length > 0 ? duplicates.matches : [],
  };
}

export async function deleteCustomerPhone({ actor, customerId, phoneId, db = prisma }) {
  const existing = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "manage"),
    },
    select: { id: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پرونده شخص یافت نشد یا مجوز حذف شماره را ندارید.",
    };
  }

  const deleted = await db.customerPhone.deleteMany({
    where: {
      id: phoneId,
      customerId: existing.id,
      workspaceId: actor.workspaceId,
    },
  });

  if (deleted.count === 0) {
    return { ok: false, status: 404, code: "NOT_FOUND", error: "شماره تماس مورد نظر یافت نشد." };
  }

  return { ok: true, deletedId: phoneId };
}

export async function createCustomerRequirement({ actor, customerId, input, db = prisma }) {
  const existing = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "manage"),
    },
    select: { id: true, requirements: { select: { id: true } } },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پرونده شخص یافت نشد یا مجوز افزودن نیازمندی را ندارید.",
    };
  }

  const payload = buildRequirementsPayload({
    ...input,
    isPrimary: existing.requirements.length === 0 ? true : Boolean(input.isPrimary),
  });

  const created = await db.$transaction(async (tx) => {
    if (payload.isPrimary) {
      await tx.customerRequirement.updateMany({
        where: { customerId: existing.id, isPrimary: true },
        data: { isPrimary: false },
      });
    }
    return tx.customerRequirement.create({
      data: {
        customerId: existing.id,
        ...payload,
      },
    });
  });

  return { ok: true, requirement: serializeRequirement(created) };
}

export async function updateCustomerRequirement({
  actor,
  customerId,
  requirementId,
  input,
  db = prisma,
}) {
  const existing = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "manage"),
    },
    select: { id: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پرونده شخص یافت نشد یا مجوز ویرایش نیازمندی را ندارید.",
    };
  }

  const target = await db.customerRequirement.findFirst({
    where: { id: requirementId, customerId: existing.id },
  });
  if (!target) {
    return { ok: false, status: 404, code: "NOT_FOUND", error: "نیازمندی مورد نظر یافت نشد." };
  }

  const payload = buildRequirementsPayload({
    title: input.title ?? target.title,
    isPrimary: input.isPrimary ?? target.isPrimary,
    dealType: input.dealType ?? target.dealType,
    propertyType: input.propertyType ?? target.propertyType,
    budgetMax: input.budgetMax !== undefined ? input.budgetMax : target.budgetMax,
    depositMax: input.depositMax !== undefined ? input.depositMax : target.depositMax,
    monthlyRentMax:
      input.monthlyRentMax !== undefined ? input.monthlyRentMax : target.monthlyRentMax,
    locations: input.locations ?? target.locations,
    minArea: input.minArea ?? target.minArea,
    minBedrooms: input.minBedrooms ?? target.minBedrooms,
    mustHave: input.mustHave ?? target.mustHave,
    note: input.note ?? target.note,
  });

  const updated = await db.$transaction(async (tx) => {
    if (payload.isPrimary) {
      await tx.customerRequirement.updateMany({
        where: { customerId: existing.id, id: { not: target.id }, isPrimary: true },
        data: { isPrimary: false },
      });
    }
    return tx.customerRequirement.update({
      where: { id: target.id },
      data: payload,
    });
  });

  return { ok: true, requirement: serializeRequirement(updated) };
}

export async function deleteCustomerRequirement({ actor, customerId, requirementId, db = prisma }) {
  const existing = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "manage"),
    },
    select: { id: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پرونده شخص یافت نشد یا مجوز حذف نیازمندی را ندارید.",
    };
  }

  const target = await db.customerRequirement.findFirst({
    where: { id: requirementId, customerId: existing.id },
    select: { id: true, isPrimary: true },
  });
  if (!target) {
    return { ok: false, status: 404, code: "NOT_FOUND", error: "نیازمندی مورد نظر یافت نشد." };
  }

  await db.$transaction(async (tx) => {
    await tx.customerRequirement.delete({ where: { id: target.id } });
    if (target.isPrimary) {
      const nextPrimary = await tx.customerRequirement.findFirst({
        where: { customerId: existing.id },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (nextPrimary) {
        await tx.customerRequirement.update({
          where: { id: nextPrimary.id },
          data: { isPrimary: true },
        });
      }
    }
  });

  return { ok: true, deletedId: requirementId };
}

export async function getCustomerProfile({ actor, customerId, db = prisma }) {
  const base = await getCustomerById({ actor, customerId, db });
  if (!base.ok) return base;

  const canViewProperties = hasPermission(actor, "properties.view");
  const canViewVisits = hasPermission(actor, "visits.view");
  const canViewTransactions = hasPermission(actor, "transactions.view");
  const canViewFollowups = hasPermission(actor, "followups.view");

  const [listedRelationships, visits, transactions, followups] = await Promise.all([
    canViewProperties
      ? db.propertyRelationship.findMany({
          where: {
            workspaceId: actor.workspaceId,
            customerId,
            property: buildScopeWhere(actor, "properties", "view"),
          },
          include: {
            property: {
              include: {
                agent: { select: AGENT_SELECT },
              },
            },
          },
          orderBy: [{ endedAt: "asc" }, { startedAt: "desc" }],
        })
      : [],
    canViewVisits
      ? db.propertyVisit.findMany({
          where: {
            customerId,
            ...buildScopeWhere(actor, "visits", "view"),
          },
          include: {
            agent: { select: AGENT_SELECT },
            items: {
              orderBy: { sortOrder: "asc" },
              include: {
                property: {
                  select: {
                    id: true,
                    code: true,
                    title: true,
                    dealType: true,
                    propertyType: true,
                    status: true,
                    district: true,
                    area: true,
                    price: true,
                    deposit: true,
                    monthlyRent: true,
                  },
                },
                followups: canViewFollowups
                  ? {
                      select: { id: true, title: true, status: true, dueDate: true, dueTime: true },
                    }
                  : false,
              },
            },
          },
          orderBy: { visitedAt: "desc" },
        })
      : [],
    canViewTransactions
      ? db.propertyTransaction.findMany({
          where: {
            ...buildScopeWhere(actor, "transactions", "view"),
            parties: { some: { customerId } },
          },
          include: {
            agent: { select: AGENT_SELECT },
            property: {
              select: {
                id: true,
                code: true,
                title: true,
                dealType: true,
                propertyType: true,
                status: true,
                district: true,
                area: true,
              },
            },
            parties: {
              include: {
                customer: { select: { id: true, name: true, phone: true, agentId: true } },
              },
            },
          },
          orderBy: { transactionDate: "desc" },
        })
      : [],
    canViewFollowups
      ? db.followUp.findMany({
          where: {
            customerId,
            ...buildScopeWhere(actor, "followups", "view"),
          },
          include: {
            property: { select: { id: true, code: true, title: true, district: true } },
            visitItem: { select: { id: true, visitId: true, propertyId: true, decision: true, interestLevel: true } },
            assignee: { select: AGENT_SELECT },
          },
          orderBy: [{ status: "asc" }, { dueDate: "asc" }, { dueTime: "asc" }],
        })
      : [],
  ]);

  const completedBuyerTxPropertyIds = new Set(
    transactions
      .filter(
        (tx) =>
          tx.status === "completed" &&
          tx.parties.some((p) => p.customerId === customerId && (p.role === "buyer" || p.role === "tenant")),
      )
      .map((tx) => tx.propertyId),
  );

  const purchasedTransactions = transactions
    .filter(
      (tx) =>
        tx.status === "completed" &&
        tx.parties.some((p) => p.customerId === customerId && p.role === "buyer"),
    )
    .map((tx) =>
      serializeTransaction(tx, {
        includePrivateNotes: canViewTransactionPrivate(actor, tx),
        includeFinancials: true,
        partyPhoneResolver: (customer) => canViewCustomerContact(actor, customer),
      }),
    );

  return {
    ok: true,
    profile: {
      customer: base.customer,
      purchasedTransactions,
      allTransactions: transactions.map((tx) =>
        serializeTransaction(tx, {
          includePrivateNotes: canViewTransactionPrivate(actor, tx),
          includeFinancials: true,
          partyPhoneResolver: (customer) => canViewCustomerContact(actor, customer),
        }),
      ),
      listedProperties: listedRelationships.map((rel) =>
        serializePropertyRelationship(rel, {
          includeCustomerName: true,
          includeCustomerPhone: true,
          includeNotes: true,
        }),
      ),
      visits: visits.map((visit) =>
        serializeVisit(visit, {
          includePrivateNotes: canViewVisitPrivateNotes(actor, visit),
          includeCustomerPhone: true,
          purchasedPropertyIds: completedBuyerTxPropertyIds,
        }),
      ),
      followups: followups.map(serializeFollowUp),
    },
  };
}

export async function getCustomerTimeline({
  actor,
  customerId,
  page = 1,
  pageSize = 50,
  db = prisma,
}) {
  const customer = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "view"),
    },
    select: { id: true, name: true, createdAt: true },
  });

  if (!customer) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پرونده شخص یافت نشد یا به آن دسترسی ندارید.",
    };
  }

  const canViewProperties = hasPermission(actor, "properties.view");
  const canViewFollowups = hasPermission(actor, "followups.view");
  const canViewVisits = hasPermission(actor, "visits.view");
  const canViewTransactions = hasPermission(actor, "transactions.view");

  const [interactions, visits, followups, transactions, relationships] = await Promise.all([
    db.customerInteraction.findMany({
      where: {
        customerId: customer.id,
        ...buildScopeWhere(actor, "customerInteractions", "view"),
      },
      include: {
        actor: { select: AGENT_SELECT },
        property: { select: { id: true, code: true, title: true, district: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    canViewVisits
      ? db.propertyVisit.findMany({
          where: {
            customerId: customer.id,
            ...buildScopeWhere(actor, "visits", "view"),
          },
          include: {
            agent: { select: AGENT_SELECT },
            items: {
              orderBy: { sortOrder: "asc" },
              include: {
                property: { select: { id: true, code: true, title: true, district: true } },
              },
            },
          },
          orderBy: { visitedAt: "desc" },
        })
      : [],
    canViewFollowups
      ? db.followUp.findMany({
          where: {
            customerId: customer.id,
            ...buildScopeWhere(actor, "followups", "view"),
          },
          include: {
            property: { select: { id: true, code: true, title: true, district: true } },
            assignee: { select: AGENT_SELECT },
          },
          orderBy: [{ status: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
        })
      : [],
    canViewTransactions
      ? db.propertyTransaction.findMany({
          where: {
            ...buildScopeWhere(actor, "transactions", "view"),
            parties: { some: { customerId: customer.id } },
          },
          include: {
            agent: { select: AGENT_SELECT },
            property: { select: { id: true, code: true, title: true, district: true } },
          },
          orderBy: { transactionDate: "desc" },
        })
      : [],
    canViewProperties
      ? db.propertyRelationship.findMany({
          where: {
            workspaceId: actor.workspaceId,
            customerId: customer.id,
            property: buildScopeWhere(actor, "properties", "view"),
          },
          include: {
            property: { select: { id: true, code: true, title: true, district: true } },
          },
          orderBy: { startedAt: "desc" },
        })
      : [],
  ]);

  const events = [];
  const seenEventIds = new Set();

  function pushEvent(ev) {
    if (seenEventIds.has(ev.id)) return;
    seenEventIds.add(ev.id);
    events.push(ev);
  }

  for (const item of interactions) {
    const serialized = serializeInteraction(item);
    pushEvent({
      id: `interaction:${serialized.id}`,
      sourceType: "interaction",
      eventType: serialized.type,
      occurredAt: serialized.createdAt,
      title: serialized.title,
      note: serialized.note,
      property: serialized.property,
      agent: serialized.actor,
    });
  }

  for (const visit of visits) {
    const includeVisitPrivate = canViewVisitPrivateNotes(actor, visit);
    const serialized = serializeVisit(visit, { includePrivateNotes: includeVisitPrivate });
    pushEvent({
      id: `visit:${serialized.id}`,
      sourceType: "visit",
      eventType: serialized.status === "cancelled" ? "property_visit_cancelled" : "property_visit",
      occurredAt:
        serialized.status === "cancelled" && serialized.cancelledAt
          ? serialized.cancelledAt
          : serialized.visitedAt,
      title:
        serialized.status === "cancelled"
          ? `بازدید ملکی لغو شد (${serialized.items.length} فایل)`
          : `بازدید ملکی (${serialized.items.length} فایل)`,
      note: serialized.overallFeedback || "",
      status: serialized.status,
      property: serialized.items[0]?.property || null,
      properties: serialized.items.map((i) => i.property).filter(Boolean),
      agent: serialized.agent,
    });
  }

  for (const fu of followups) {
    const serialized = serializeFollowUp(fu);
    const occurredAt =
      serialized.status === "done"
        ? serialized.completedAt || serialized.createdAt
        : serialized.dueDate
          ? `${serialized.dueDate}T${serialized.dueTime || "10:00"}:00+03:30`
          : serialized.createdAt;
    pushEvent({
      id: `followup:${serialized.id}`,
      sourceType: "followup",
      eventType: `followup_${serialized.status}`,
      occurredAt,
      title: serialized.title,
      note: serialized.note,
      status: serialized.status,
      dueDate: serialized.dueDate,
      dueTime: serialized.dueTime,
      property: serialized.property,
      agent: serialized.assignee,
    });
  }

  for (const tx of transactions) {
    const includeTxPrivate = canViewTransactionPrivate(actor, tx);
    const serialized = serializeTransaction(tx, {
      includePrivateNotes: includeTxPrivate,
      includeFinancials: true,
    });
    pushEvent({
      id: `transaction:${serialized.id}`,
      sourceType: "transaction",
      eventType: `transaction_${serialized.status}`,
      occurredAt: serialized.completedAt || serialized.cancelledAt || serialized.transactionDate,
      title:
        serialized.status === "completed"
          ? "معامله قطعی ثبت شد"
          : serialized.status === "cancelled"
            ? serialized.reversedAt
              ? "معامله تکمیل‌شده برگشت خورد"
              : "معامله لغو شد"
            : "معامله در جریان",
      note: includeTxPrivate ? serialized.notes || "" : "",
      status: serialized.status,
      dealType: serialized.dealType,
      property: serialized.property,
      agent: serialized.agent,
    });
  }

  for (const rel of relationships) {
    const labelFa = RELATIONSHIP_TYPE_LABELS_FA[rel.relationshipType] || rel.relationshipType;
    const startedIso = rel.startedAt instanceof Date ? rel.startedAt.toISOString() : rel.startedAt;
    pushEvent({
      id: `relationship:start:${rel.id}`,
      sourceType: "property_relationship",
      eventType: rel.relationshipType,
      occurredAt: startedIso,
      title: `ثبت ارتباط ملک (${labelFa})`,
      note: "",
      property: rel.property || null,
      agent: null,
    });
    if (rel.endedAt) {
      const endedIso = rel.endedAt instanceof Date ? rel.endedAt.toISOString() : rel.endedAt;
      pushEvent({
        id: `relationship:end:${rel.id}`,
        sourceType: "property_relationship",
        eventType: `${rel.relationshipType}_ended`,
        occurredAt: endedIso,
        title: `پایان ارتباط ملک (${labelFa})`,
        note: "",
        property: rel.property || null,
        agent: null,
      });
    }
  }

  events.sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

  const safePage = Number.isFinite(page) && page > 0 ? Math.trunc(page) : 1;
  const safeSize = Number.isFinite(pageSize) && pageSize > 0 ? Math.min(100, Math.trunc(pageSize)) : 50;
  const total = events.length;
  const start = (safePage - 1) * safeSize;
  const paginatedItems = events.slice(start, start + safeSize);

  return {
    ok: true,
    items: paginatedItems,
    pagination: buildPaginationMeta({ page: safePage, pageSize: safeSize, total }),
  };
}
