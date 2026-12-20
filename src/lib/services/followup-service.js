import { prisma } from "../db/prisma.js";
import { buildScopeWhere } from "../auth/permissions.js";
import {
  buildPaginationMeta,
  resolveAssignableMember,
  serializeFollowUp,
} from "./crm-helpers.js";

const FOLLOWUP_INCLUDE = {
  customer: {
    select: { id: true, name: true, phone: true, status: true },
  },
  property: {
    select: { id: true, code: true, title: true, district: true },
  },
  visitItem: {
    select: { id: true, visitId: true, propertyId: true, decision: true, interestLevel: true },
  },
  assignee: {
    select: {
      id: true,
      title: true,
      role: true,
      status: true,
      user: { select: { name: true, phone: true } },
    },
  },
};

function getTodayDateKey(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function listFollowUps({
  actor,
  filters = {},
  page = 1,
  pageSize = 50,
  now = new Date(),
  db = prisma,
}) {
  const where = {
    ...buildScopeWhere(actor, "followups", "view"),
  };

  if (filters.customerId) where.customerId = filters.customerId;
  if (filters.propertyId) where.propertyId = filters.propertyId;
  if (filters.status) where.status = filters.status;
  if (filters.priority) where.priority = filters.priority;

  const today = getTodayDateKey(now);
  if (filters.bucket === "done") {
    where.status = "done";
  } else if (filters.bucket === "overdue") {
    where.status = "pending";
    where.dueDate = { lt: today };
  } else if (filters.bucket === "today") {
    where.status = "pending";
    where.dueDate = today;
  } else if (filters.bucket === "upcoming") {
    where.status = "pending";
    where.dueDate = { gt: today };
  } else if (filters.bucket === "open") {
    where.status = "pending";
  }

  if (filters.q) {
    const q = String(filters.q).trim();
    if (q) {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { note: { contains: q, mode: "insensitive" } },
            { customer: { name: { contains: q, mode: "insensitive" } } },
            { property: { title: { contains: q, mode: "insensitive" } } },
          ],
        },
      ];
    }
  }

  const skip = (page - 1) * pageSize;
  const orderBy =
    filters.bucket === "done"
      ? [{ completedAt: "desc" }, { updatedAt: "desc" }]
      : [{ dueDate: "asc" }, { dueTime: "asc" }];

  const [total, rows] = await Promise.all([
    db.followUp.count({ where }),
    db.followUp.findMany({
      where,
      include: FOLLOWUP_INCLUDE,
      orderBy,
      skip,
      take: pageSize,
    }),
  ]);

  return {
    items: rows.map(serializeFollowUp),
    pagination: buildPaginationMeta({ page, pageSize, total }),
  };
}

export async function getFollowUpSummary({ actor, now = new Date(), db = prisma }) {
  const scopeWhere = buildScopeWhere(actor, "followups", "view");
  const today = getTodayDateKey(now);

  const [overdueCount, todayCount, dueItems] = await Promise.all([
    db.followUp.count({
      where: { ...scopeWhere, status: "pending", dueDate: { lt: today } },
    }),
    db.followUp.count({
      where: { ...scopeWhere, status: "pending", dueDate: today },
    }),
    db.followUp.findMany({
      where: { ...scopeWhere, status: "pending", dueDate: { lte: today } },
      include: FOLLOWUP_INCLUDE,
      orderBy: [{ dueDate: "asc" }, { dueTime: "asc" }],
      take: 3,
    }),
  ]);

  return {
    overdue: overdueCount,
    today: todayCount,
    dueCount: overdueCount + todayCount,
    dueItems: dueItems.map(serializeFollowUp),
  };
}

export async function createFollowUp({ actor, input, db = prisma }) {
  const assignee = await resolveAssignableMember({
    db,
    actor,
    resource: "followups",
    requestedMemberId: input.assigneeId,
  });
  if (!assignee.ok) return assignee;

  const customer = await db.customer.findFirst({
    where: {
      id: input.customerId,
      workspaceId: actor.workspaceId,
    },
    select: { id: true, name: true },
  });
  if (!customer) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_CUSTOMER",
      error: "مشتری انتخاب‌شده در این فضای کاری یافت نشد.",
    };
  }

  let validatedPropertyId = null;
  if (input.propertyId) {
    const property = await db.property.findFirst({
      where: {
        id: input.propertyId,
        workspaceId: actor.workspaceId,
      },
      select: { id: true },
    });
    if (!property) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_PROPERTY",
        error: "فایل ملکی انتخاب‌شده در این فضای کاری یافت نشد.",
      };
    }
    validatedPropertyId = property.id;
  }

  let validatedVisitItemId = null;
  if (input.visitItemId) {
    const visitItem = await db.propertyVisitItem.findFirst({
      where: {
        id: input.visitItemId,
        workspaceId: actor.workspaceId,
        visit: { customerId: customer.id },
      },
      select: { id: true, propertyId: true },
    });
    if (!visitItem) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_VISIT_ITEM",
        error: "آیتم بازدید انتخاب‌شده معتبر نیست یا به این شخص تعلق ندارد.",
      };
    }
    validatedVisitItemId = visitItem.id;
    if (!validatedPropertyId) {
      validatedPropertyId = visitItem.propertyId;
    }
  }

  const created = await db.$transaction(async (tx) => {
    const followup = await tx.followUp.create({
      data: {
        workspaceId: actor.workspaceId,
        customerId: customer.id,
        propertyId: validatedPropertyId,
        visitItemId: validatedVisitItemId,
        assigneeId: assignee.memberId,
        title: input.title,
        type: input.type || "call",
        priority: input.priority || "medium",
        status: "pending",
        dueDate: input.dueDate,
        dueTime: input.dueTime || "10:00",
        note: input.note || "",
      },
      include: FOLLOWUP_INCLUDE,
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "followup",
        title: "پیگیری جدید ایجاد شد",
        description: `«${followup.title}» برای ${customer.name} ثبت شد.`,
        targetType: "followup",
        targetId: followup.id,
      },
    });

    return followup;
  });

  return { ok: true, followup: serializeFollowUp(created) };
}

export async function updateFollowUp({ actor, followupId, input, db = prisma }) {
  const existing = await db.followUp.findFirst({
    where: {
      id: followupId,
      ...buildScopeWhere(actor, "followups", "manage"),
    },
    select: { id: true, title: true, status: true, customerId: true, propertyId: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پیگیری مورد نظر یافت نشد یا مجوز ویرایش آن را ندارید.",
    };
  }

  const data = {};
  for (const field of ["title", "type", "priority", "dueDate", "dueTime", "note"]) {
    if (input[field] !== undefined) data[field] = input[field];
  }

  if (input.propertyId !== undefined) {
    if (input.propertyId === null || input.propertyId === "") {
      data.propertyId = null;
    } else {
      const property = await db.property.findFirst({
        where: { id: input.propertyId, workspaceId: actor.workspaceId },
        select: { id: true },
      });
      if (!property) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_PROPERTY",
          error: "فایل ملکی انتخاب‌شده در این فضای کاری یافت نشد.",
        };
      }
      data.propertyId = property.id;
    }
  }

  if (input.visitItemId !== undefined) {
    if (input.visitItemId === null || input.visitItemId === "") {
      data.visitItemId = null;
    } else {
      const visitItem = await db.propertyVisitItem.findFirst({
        where: {
          id: input.visitItemId,
          workspaceId: actor.workspaceId,
          visit: { customerId: existing.customerId },
        },
        select: { id: true, propertyId: true },
      });
      if (!visitItem) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_VISIT_ITEM",
          error: "آیتم بازدید انتخاب‌شده معتبر نیست یا به این شخص تعلق ندارد.",
        };
      }
      const effectivePropertyId =
        data.propertyId !== undefined ? data.propertyId : existing.propertyId;
      if (effectivePropertyId && effectivePropertyId !== visitItem.propertyId) {
        return {
          ok: false,
          status: 400,
          code: "VISIT_ITEM_PROPERTY_MISMATCH",
          error: "ملک پیگیری با ملک آیتم بازدید انتخاب‌شده مطابقت ندارد.",
        };
      }
      data.visitItemId = visitItem.id;
      if (!effectivePropertyId) {
        data.propertyId = visitItem.propertyId;
      }
    }
  }

  if (input.assigneeId !== undefined) {
    const assignee = await resolveAssignableMember({
      db,
      actor,
      resource: "followups",
      requestedMemberId: input.assigneeId,
    });
    if (!assignee.ok) return assignee;
    data.assigneeId = assignee.memberId;
  }

  let activityTitle = "پیگیری ویرایش شد";
  if (input.status !== undefined) {
    data.status = input.status;
    if (input.status === "done" && existing.status !== "done") {
      data.completedAt = new Date();
      activityTitle = "پیگیری انجام شد";
    } else if (input.status === "pending" && existing.status === "done") {
      data.completedAt = null;
      activityTitle = "پیگیری بازگشایی شد";
    }
  } else if (input.dueDate !== undefined) {
    activityTitle = "موعد پیگیری تغییر کرد";
  }

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.followUp.update({
      where: { id: existing.id },
      data,
      include: FOLLOWUP_INCLUDE,
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "followup",
        title: activityTitle,
        description: `«${row.title}» به‌روزرسانی شد.`,
        targetType: "followup",
        targetId: row.id,
      },
    });

    return row;
  });

  return { ok: true, followup: serializeFollowUp(updated) };
}

export async function deleteFollowUp({ actor, followupId, db = prisma }) {
  const existing = await db.followUp.findFirst({
    where: {
      id: followupId,
      ...buildScopeWhere(actor, "followups", "manage"),
    },
    select: { id: true, title: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پیگیری مورد نظر یافت نشد یا مجوز حذف آن را ندارید.",
    };
  }

  await db.$transaction(async (tx) => {
    await tx.followUp.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "followup",
        title: "پیگیری حذف شد",
        description: `«${existing.title}» حذف شد.`,
        targetType: "followup",
        targetId: existing.id,
      },
    });
  });

  return { ok: true, deletedId: existing.id };
}
