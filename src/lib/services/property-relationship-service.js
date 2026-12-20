import { prisma } from "../db/prisma.js";
import { buildScopeWhere } from "../auth/permissions.js";
import {
  canViewCustomerContact,
  serializePropertyRelationship,
} from "./crm-helpers.js";

const CUSTOMER_SUMMARY_SELECT = {
  id: true,
  name: true,
  phone: true,
  agentId: true,
};

export async function listPropertyRelationships({
  actor,
  propertyId,
  includeEnded = true,
  db = prisma,
}) {
  const property = await db.property.findFirst({
    where: {
      id: propertyId,
      ...buildScopeWhere(actor, "properties", "view"),
    },
    select: { id: true },
  });

  if (!property) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "فایل ملکی یافت نشد یا به آن دسترسی ندارید.",
    };
  }

  const rows = await db.propertyRelationship.findMany({
    where: {
      workspaceId: actor.workspaceId,
      propertyId: property.id,
      ...(includeEnded ? {} : { endedAt: null }),
    },
    include: {
      customer: {
        select: CUSTOMER_SUMMARY_SELECT,
      },
    },
    orderBy: [{ endedAt: "asc" }, { isPrimary: "desc" }, { startedAt: "desc" }],
  });

  return {
    ok: true,
    items: rows.map((row) => {
      const canSeeCustomer = canViewCustomerContact(actor, row.customer);
      return serializePropertyRelationship(row, {
        includeCustomerName: canSeeCustomer,
        includeCustomerPhone: canSeeCustomer,
        includeNotes: canSeeCustomer,
      });
    }),
  };
}

export async function createPropertyRelationship({ actor, propertyId, input, db = prisma }) {
  const propertyInWorkspace = await db.property.findFirst({
    where: { id: propertyId, workspaceId: actor.workspaceId },
    select: { id: true, title: true, agentId: true },
  });

  if (!propertyInWorkspace) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "فایل ملکی یافت نشد.",
    };
  }

  const property = await db.property.findFirst({
    where: {
      id: propertyId,
      ...buildScopeWhere(actor, "properties", "manage"),
    },
    select: { id: true, title: true },
  });

  if (!property) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN_PROPERTY_SCOPE",
      error: "شما مجوز مدیریت ارتباطات این فایل ملکی را ندارید.",
    };
  }

  const customerInWorkspace = await db.customer.findFirst({
    where: { id: input.customerId, workspaceId: actor.workspaceId },
    select: CUSTOMER_SUMMARY_SELECT,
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
      error: "شما مجوز دسترسی به این شخص در محدوده فعلی خود را ندارید.",
    };
  }

  const duplicateActive = await db.propertyRelationship.findFirst({
    where: {
      workspaceId: actor.workspaceId,
      propertyId: property.id,
      customerId: customerInWorkspace.id,
      relationshipType: input.relationshipType,
      endedAt: null,
    },
    select: { id: true },
  });

  if (duplicateActive) {
    return {
      ok: false,
      status: 409,
      code: "DUPLICATE_ACTIVE_RELATIONSHIP",
      error: "این ارتباط فعال پیش‌تر برای این شخص و ملک ثبت شده است.",
    };
  }

  const created = await db.$transaction(async (tx) => {
    if (input.isPrimary) {
      await tx.propertyRelationship.updateMany({
        where: {
          workspaceId: actor.workspaceId,
          propertyId: property.id,
          endedAt: null,
          isPrimary: true,
        },
        data: { isPrimary: false },
      });
    }

    const row = await tx.propertyRelationship.create({
      data: {
        workspaceId: actor.workspaceId,
        propertyId: property.id,
        customerId: customerInWorkspace.id,
        relationshipType: input.relationshipType,
        sharePercent: input.sharePercent ?? null,
        isPrimary: Boolean(input.isPrimary),
        notes: input.notes || "",
        startedAt: input.startedAt ? new Date(input.startedAt) : new Date(),
      },
      include: {
        customer: { select: CUSTOMER_SUMMARY_SELECT },
      },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "property",
        title: "ارتباط مالک/سپرده‌گذار ثبت شد",
        description: `«${customerInWorkspace.name}» به عنوان ${input.relationshipType} برای «${property.title}» ثبت شد.`,
        targetType: "property",
        targetId: property.id,
      },
    });

    return row;
  });

  const canSeeCustomer = canViewCustomerContact(actor, created.customer);
  return {
    ok: true,
    relationship: serializePropertyRelationship(created, {
      includeCustomerName: canSeeCustomer,
      includeCustomerPhone: canSeeCustomer,
      includeNotes: canSeeCustomer,
    }),
  };
}

export async function updatePropertyRelationship({
  actor,
  propertyId,
  relationshipId,
  input,
  db = prisma,
}) {
  const property = await db.property.findFirst({
    where: {
      id: propertyId,
      ...buildScopeWhere(actor, "properties", "manage"),
    },
    select: { id: true },
  });

  if (!property) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "فایل ملکی یافت نشد یا مجوز مدیریت ارتباطات آن را ندارید.",
    };
  }

  const existing = await db.propertyRelationship.findFirst({
    where: {
      id: relationshipId,
      propertyId: property.id,
      workspaceId: actor.workspaceId,
    },
    include: { customer: { select: CUSTOMER_SUMMARY_SELECT } },
  });

  if (!existing) {
    return { ok: false, status: 404, code: "NOT_FOUND", error: "ارتباط مورد نظر یافت نشد." };
  }

  if (!canViewCustomerContact(actor, existing.customer)) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN_CUSTOMER_SCOPE",
      error: "شما مجوز ویرایش ارتباط این شخص را ندارید.",
    };
  }

  const updated = await db.$transaction(async (tx) => {
    if (input.isPrimary) {
      await tx.propertyRelationship.updateMany({
        where: {
          workspaceId: actor.workspaceId,
          propertyId: property.id,
          id: { not: existing.id },
          endedAt: null,
          isPrimary: true,
        },
        data: { isPrimary: false },
      });
    }

    return tx.propertyRelationship.update({
      where: { id: existing.id },
      data: {
        ...(input.relationshipType !== undefined
          ? { relationshipType: input.relationshipType }
          : {}),
        ...(input.sharePercent !== undefined ? { sharePercent: input.sharePercent } : {}),
        ...(input.isPrimary !== undefined ? { isPrimary: Boolean(input.isPrimary) } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: {
        customer: { select: CUSTOMER_SUMMARY_SELECT },
      },
    });
  });

  const canSeeCustomer = canViewCustomerContact(actor, updated.customer);
  return {
    ok: true,
    relationship: serializePropertyRelationship(updated, {
      includeCustomerName: canSeeCustomer,
      includeCustomerPhone: canSeeCustomer,
      includeNotes: canSeeCustomer,
    }),
  };
}

export async function endPropertyRelationship({
  actor,
  propertyId,
  relationshipId,
  endedAt = null,
  db = prisma,
}) {
  const property = await db.property.findFirst({
    where: {
      id: propertyId,
      ...buildScopeWhere(actor, "properties", "manage"),
    },
    select: { id: true, title: true },
  });

  if (!property) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "فایل ملکی یافت نشد یا مجوز مدیریت ارتباطات آن را ندارید.",
    };
  }

  const existing = await db.propertyRelationship.findFirst({
    where: {
      id: relationshipId,
      propertyId: property.id,
      workspaceId: actor.workspaceId,
    },
    include: { customer: { select: CUSTOMER_SUMMARY_SELECT } },
  });

  if (!existing) {
    return { ok: false, status: 404, code: "NOT_FOUND", error: "ارتباط مورد نظر یافت نشد." };
  }

  if (!canViewCustomerContact(actor, existing.customer)) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN_CUSTOMER_SCOPE",
      error: "شما مجوز پایان‌دادن ارتباط این شخص را ندارید.",
    };
  }

  if (existing.endedAt) {
    return {
      ok: true,
      alreadyEnded: true,
      relationship: serializePropertyRelationship(existing, {
        includeCustomerName: true,
        includeCustomerPhone: true,
        includeNotes: true,
      }),
    };
  }

  const ended = await db.$transaction(async (tx) => {
    const row = await tx.propertyRelationship.update({
      where: { id: existing.id },
      data: {
        endedAt: endedAt ? new Date(endedAt) : new Date(),
        isPrimary: false,
      },
      include: {
        customer: { select: CUSTOMER_SUMMARY_SELECT },
      },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "property",
        title: "ارتباط مالک/سپرده‌گذار پایان یافت",
        description: `ارتباط «${existing.customer?.name || "شخص"}» با «${property.title}» با حفظ تاریخچه بسته شد.`,
        targetType: "property",
        targetId: property.id,
      },
    });

    return row;
  });

  return {
    ok: true,
    relationship: serializePropertyRelationship(ended, {
      includeCustomerName: true,
      includeCustomerPhone: true,
      includeNotes: true,
    }),
  };
}
