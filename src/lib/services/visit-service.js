import { prisma } from "../db/prisma.js";
import { buildScopeWhere } from "../auth/permissions.js";
import {
  buildPaginationMeta,
  canViewCustomerContact,
  canViewVisitPrivateNotes,
  resolveAssignableMember,
  serializeVisit,
} from "./crm-helpers.js";

const VISIT_INCLUDE = {
  agent: {
    select: {
      id: true,
      title: true,
      role: true,
      status: true,
      user: { select: { name: true, phone: true } },
    },
  },
  customer: {
    select: { id: true, name: true, phone: true, status: true, agentId: true },
  },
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
    },
  },
};

export async function listVisits({
  actor,
  filters = {},
  page = 1,
  pageSize = 20,
  db = prisma,
}) {
  const where = {
    ...buildScopeWhere(actor, "visits", "view"),
  };

  if (filters.customerId) where.customerId = filters.customerId;
  if (filters.status) where.status = filters.status;
  if (filters.propertyId) {
    where.items = { some: { propertyId: filters.propertyId } };
  }

  const skip = (page - 1) * pageSize;
  const [total, rows] = await Promise.all([
    db.propertyVisit.count({ where }),
    db.propertyVisit.findMany({
      where,
      include: VISIT_INCLUDE,
      orderBy: [{ visitedAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: pageSize,
    }),
  ]);

  return {
    items: rows.map((row) =>
      serializeVisit(row, {
        includePrivateNotes: canViewVisitPrivateNotes(actor, row),
        includeCustomerPhone: canViewCustomerContact(actor, row.customer),
      }),
    ),
    pagination: buildPaginationMeta({ page, pageSize, total }),
  };
}

export async function getVisitById({ actor, visitId, db = prisma }) {
  const row = await db.propertyVisit.findFirst({
    where: {
      id: visitId,
      ...buildScopeWhere(actor, "visits", "view"),
    },
    include: {
      ...VISIT_INCLUDE,
      items: {
        ...VISIT_INCLUDE.items,
        include: {
          ...VISIT_INCLUDE.items.include,
          followups: {
            select: { id: true, title: true, status: true, dueDate: true, dueTime: true },
          },
        },
      },
    },
  });

  if (!row) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "بازدید مورد نظر یافت نشد یا به آن دسترسی ندارید.",
    };
  }

  return {
    ok: true,
    visit: serializeVisit(row, {
      includePrivateNotes: canViewVisitPrivateNotes(actor, row),
      includeCustomerPhone: canViewCustomerContact(actor, row.customer),
    }),
  };
}

export async function createVisit({ actor, input, db = prisma }) {
  const assignee = await resolveAssignableMember({
    db,
    actor,
    resource: "visits",
    requestedMemberId: input.agentId,
  });
  if (!assignee.ok) return assignee;

  if (input.requestKey) {
    const existingByKey = await db.propertyVisit.findUnique({
      where: {
        workspaceId_requestKey: {
          workspaceId: actor.workspaceId,
          requestKey: input.requestKey,
        },
      },
      include: VISIT_INCLUDE,
    });
    if (existingByKey) {
      return {
        ok: true,
        deduplicated: true,
        visit: serializeVisit(existingByKey, {
          includePrivateNotes: canViewVisitPrivateNotes(actor, existingByKey),
          includeCustomerPhone: canViewCustomerContact(actor, existingByKey.customer),
        }),
      };
    }
  }

  const customerInWorkspace = await db.customer.findFirst({
    where: { id: input.customerId, workspaceId: actor.workspaceId },
    select: { id: true, name: true, agentId: true },
  });

  if (!customerInWorkspace) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_CUSTOMER",
      error: "شخص انتخاب‌شده در این فضای کاری یافت نشد.",
    };
  }

  if (!canViewCustomerContact(actor, customerInWorkspace)) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN_CUSTOMER_SCOPE",
      error: "شما مجوز ثبت بازدید برای این شخص را ندارید.",
    };
  }

  const propertyIds = [...new Set((input.items || []).map((item) => item.propertyId))];
  if (propertyIds.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "NO_PROPERTIES",
      error: "حداقل یک ملک باید برای بازدید انتخاب شود.",
    };
  }

  const workspaceProperties = await db.property.findMany({
    where: {
      id: { in: propertyIds },
      workspaceId: actor.workspaceId,
    },
    select: { id: true },
  });

  if (workspaceProperties.length !== propertyIds.length) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_PROPERTY",
      error: "یک یا چند فایل ملکی انتخاب‌شده در این فضای کاری یافت نشد.",
    };
  }

  const scopedProperties = await db.property.findMany({
    where: {
      id: { in: propertyIds },
      ...buildScopeWhere(actor, "properties", "view"),
    },
    select: { id: true },
  });

  if (scopedProperties.length !== propertyIds.length) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN_PROPERTY_SCOPE",
      error: "شما مجوز ثبت بازدید برای یک یا چند فایل خارج از محدوده دسترسی خود را ندارید.",
    };
  }

  const deduplicatedItems = [];
  const seenProps = new Set();
  for (const item of input.items) {
    if (seenProps.has(item.propertyId)) continue;
    seenProps.add(item.propertyId);
    deduplicatedItems.push(item);
  }

  const created = await db.$transaction(async (tx) => {
    const visit = await tx.propertyVisit.create({
      data: {
        workspaceId: actor.workspaceId,
        customerId: customerInWorkspace.id,
        agentId: assignee.memberId,
        visitedAt: input.visitedAt ? new Date(input.visitedAt) : new Date(),
        status: input.status || "scheduled",
        overallFeedback: input.overallFeedback || "",
        privateNotes: input.privateNotes || "",
        requestKey: input.requestKey || null,
        items: {
          create: deduplicatedItems.map((item, idx) => ({
            propertyId: item.propertyId,
            interestLevel: item.interestLevel || "none",
            decision: item.decision || "considering",
            feedback: item.feedback || "",
            privateNotes: item.privateNotes || "",
            nextStep: item.nextStep || "",
            sortOrder: item.sortOrder ?? idx,
          })),
        },
      },
      include: VISIT_INCLUDE,
    });

    if (visit.status === "completed") {
      await tx.customer.update({
        where: { id: customerInWorkspace.id },
        data: { lastContactAt: visit.visitedAt },
      });
    }

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "visit",
        title: "بازدید ملکی ثبت شد",
        description: `بازدید ${deduplicatedItems.length} فایل برای ${customerInWorkspace.name} ثبت شد.`,
        targetType: "customer",
        targetId: customerInWorkspace.id,
      },
    });

    return visit;
  });

  return {
    ok: true,
    visit: serializeVisit(created, {
      includePrivateNotes: canViewVisitPrivateNotes(actor, created),
      includeCustomerPhone: canViewCustomerContact(actor, created.customer),
    }),
  };
}

export async function updateVisit({ actor, visitId, input, db = prisma }) {
  const existing = await db.propertyVisit.findFirst({
    where: {
      id: visitId,
      ...buildScopeWhere(actor, "visits", "manage"),
    },
    include: { items: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "بازدید مورد نظر یافت نشد یا مجوز ویرایش آن را ندارید.",
    };
  }

  if (existing.status === "cancelled") {
    return {
      ok: false,
      status: 409,
      code: "VISIT_CANCELLED",
      error: "بازدید لغوشده قابل ویرایش یا بازگشایی عادی نیست.",
    };
  }

  let nextAgentId;
  if (input.agentId !== undefined) {
    const assignee = await resolveAssignableMember({
      db,
      actor,
      resource: "visits",
      requestedMemberId: input.agentId,
    });
    if (!assignee.ok) return assignee;
    nextAgentId = assignee.memberId;
  }

  if (Array.isArray(input.items) && input.items.length > 0) {
    const propertyIds = [...new Set(input.items.map((i) => i.propertyId))];
    const existingPropIds = new Set((existing.items || []).map((i) => i.propertyId));
    const newlyAddedPropIds = propertyIds.filter((id) => !existingPropIds.has(id));

    if (newlyAddedPropIds.length > 0) {
      const wsProps = await db.property.findMany({
        where: { id: { in: newlyAddedPropIds }, workspaceId: actor.workspaceId },
        select: { id: true },
      });
      if (wsProps.length !== newlyAddedPropIds.length) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_PROPERTY",
          error: "یک یا چند فایل ملکی انتخاب‌شده در این فضای کاری یافت نشد.",
        };
      }

      const scopedProps = await db.property.findMany({
        where: {
          id: { in: newlyAddedPropIds },
          ...buildScopeWhere(actor, "properties", "view"),
        },
        select: { id: true },
      });
      if (scopedProps.length !== newlyAddedPropIds.length) {
        return {
          ok: false,
          status: 403,
          code: "FORBIDDEN_PROPERTY_SCOPE",
          error: "شما مجوز افزودن فایل خارج از محدوده دسترسی خود به این بازدید را ندارید.",
        };
      }
    }
  }

  const isCancelling = input.status === "cancelled";
  const now = new Date();

  const updated = await db.$transaction(async (tx) => {
    if (Array.isArray(input.items)) {
      for (let idx = 0; idx < input.items.length; idx += 1) {
        const item = input.items[idx];
        await tx.propertyVisitItem.upsert({
          where: {
            visitId_propertyId: {
              visitId: existing.id,
              propertyId: item.propertyId,
            },
          },
          update: {
            ...(item.interestLevel !== undefined ? { interestLevel: item.interestLevel } : {}),
            ...(item.decision !== undefined ? { decision: item.decision } : {}),
            ...(item.feedback !== undefined ? { feedback: item.feedback } : {}),
            ...(item.privateNotes !== undefined ? { privateNotes: item.privateNotes } : {}),
            ...(item.nextStep !== undefined ? { nextStep: item.nextStep } : {}),
            ...(item.sortOrder !== undefined ? { sortOrder: item.sortOrder } : {}),
          },
          create: {
            workspaceId: actor.workspaceId,
            visitId: existing.id,
            propertyId: item.propertyId,
            interestLevel: item.interestLevel || "none",
            decision: item.decision || "considering",
            feedback: item.feedback || "",
            privateNotes: item.privateNotes || "",
            nextStep: item.nextStep || "",
            sortOrder: item.sortOrder ?? idx,
          },
        });
      }
    }

    const row = await tx.propertyVisit.update({
      where: { id: existing.id },
      data: {
        ...(input.visitedAt !== undefined ? { visitedAt: new Date(input.visitedAt) } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.overallFeedback !== undefined ? { overallFeedback: input.overallFeedback } : {}),
        ...(input.privateNotes !== undefined ? { privateNotes: input.privateNotes } : {}),
        ...(nextAgentId !== undefined ? { agentId: nextAgentId } : {}),
        ...(isCancelling
          ? {
              cancelledAt: now,
              cancellationReason: input.cancellationReason || null,
            }
          : {}),
      },
      include: VISIT_INCLUDE,
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "visit",
        title: isCancelling ? "بازدید ملکی لغو شد" : "بازدید ملکی به‌روزرسانی شد",
        description: isCancelling
          ? `بازدید ${row.customer?.name || ""} لغو شد${input.cancellationReason ? `: ${input.cancellationReason}` : "."}`
          : `اطلاعات بازدید ${row.customer?.name || ""} به‌روزرسانی شد.`,
        targetType: "customer",
        targetId: existing.customerId,
      },
    });

    return row;
  });

  return {
    ok: true,
    visit: serializeVisit(updated, {
      includePrivateNotes: canViewVisitPrivateNotes(actor, updated),
      includeCustomerPhone: canViewCustomerContact(actor, updated.customer),
    }),
  };
}

export async function cancelVisit({ actor, visitId, reason = null, db = prisma }) {
  return updateVisit({
    actor,
    visitId,
    input: {
      status: "cancelled",
      ...(reason ? { cancellationReason: reason } : {}),
    },
    db,
  });
}

export async function reopenVisit({ actor, visitId, reason, db = prisma }) {
  const cleanReason = String(reason || "").trim();
  if (cleanReason.length < 5) {
    return {
      ok: false,
      status: 400,
      code: "REASON_REQUIRED",
      error: "ثبت دلیل حداقل ۵ کاراکتری برای بازگشایی بازدید الزامی است.",
    };
  }

  const existing = await db.propertyVisit.findFirst({
    where: {
      id: visitId,
      ...buildScopeWhere(actor, "visits", "manage"),
    },
    select: { id: true, status: true, customerId: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "بازدید مورد نظر یافت نشد یا مجوز بازگشایی آن را ندارید.",
    };
  }

  if (existing.status !== "cancelled") {
    return {
      ok: false,
      status: 409,
      code: "NOT_CANCELLED",
      error: "فقط بازدیدهای لغوشده قابل بازگشایی هستند.",
    };
  }

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.propertyVisit.update({
      where: { id: existing.id },
      data: {
        status: "scheduled",
        cancelledAt: null,
        cancellationReason: null,
      },
      include: VISIT_INCLUDE,
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "visit",
        title: "بازدید لغوشده بازگشایی شد",
        description: `دلیل بازگشایی: ${cleanReason}`,
        targetType: "customer",
        targetId: existing.customerId,
      },
    });

    return row;
  });

  return {
    ok: true,
    visit: serializeVisit(updated, {
      includePrivateNotes: canViewVisitPrivateNotes(actor, updated),
      includeCustomerPhone: canViewCustomerContact(actor, updated.customer),
    }),
  };
}
