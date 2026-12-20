import { prisma } from "../db/prisma.js";
import { buildScopeWhere } from "../auth/permissions.js";
import { serializeInteraction } from "./crm-helpers.js";

const INTERACTION_INCLUDE = {
  actor: {
    select: {
      id: true,
      title: true,
      role: true,
      status: true,
      user: { select: { name: true, phone: true } },
    },
  },
  property: {
    select: { id: true, code: true, title: true, district: true },
  },
};

export async function listCustomerInteractions({ actor, customerId, db = prisma }) {
  const customer = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "view"),
    },
    select: { id: true },
  });

  if (!customer) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پرونده مشتری یافت نشد یا به آن دسترسی ندارید.",
    };
  }

  const rows = await db.customerInteraction.findMany({
    where: {
      customerId: customer.id,
      ...buildScopeWhere(actor, "customerInteractions", "view"),
    },
    include: INTERACTION_INCLUDE,
    orderBy: { createdAt: "desc" },
  });

  return { ok: true, items: rows.map(serializeInteraction) };
}

export async function createCustomerInteraction({ actor, customerId, input, db = prisma }) {
  const customer = await db.customer.findFirst({
    where: {
      id: customerId,
      ...buildScopeWhere(actor, "customers", "view"),
    },
    select: { id: true, name: true, archivedAt: true },
  });

  if (!customer) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "پرونده مشتری یافت نشد یا به آن دسترسی ندارید.",
    };
  }

  let validatedProperty = null;
  if (input.propertyId) {
    validatedProperty = await db.property.findFirst({
      where: {
        id: input.propertyId,
        workspaceId: actor.workspaceId,
      },
      select: { id: true, title: true, code: true },
    });
    if (!validatedProperty) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_PROPERTY",
        error: "فایل ملکی انتخاب‌شده در این فضای کاری یافت نشد.",
      };
    }
  }

  // Prevent duplicate property proposals for the same customer & property.
  if (input.type === "proposal" && validatedProperty) {
    const existingProposal = await db.customerInteraction.findFirst({
      where: {
        workspaceId: actor.workspaceId,
        customerId: customer.id,
        propertyId: validatedProperty.id,
        type: "proposal",
      },
      select: { id: true },
    });
    if (existingProposal) {
      return {
        ok: false,
        status: 409,
        code: "ALREADY_PROPOSED",
        error: "این فایل پیش‌تر به این مشتری پیشنهاد شده است.",
      };
    }
  }

  const now = new Date();
  const created = await db.$transaction(async (tx) => {
    const interaction = await tx.customerInteraction.create({
      data: {
        workspaceId: actor.workspaceId,
        customerId: customer.id,
        propertyId: validatedProperty?.id || null,
        actorId: actor.id,
        type: input.type || "note",
        title: input.title,
        note: input.note || "",
      },
      include: INTERACTION_INCLUDE,
    });

    await tx.customer.update({
      where: { id: customer.id },
      data: { lastContactAt: now },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "interaction",
        title: input.type === "proposal" ? "فایل به مشتری پیشنهاد شد" : "تعامل جدید ثبت شد",
        description: `«${interaction.title}» برای ${customer.name} ثبت شد.`,
        targetType: "customer",
        targetId: customer.id,
      },
    });

    return interaction;
  });

  return { ok: true, interaction: serializeInteraction(created) };
}

export async function updateCustomerInteraction({
  actor,
  customerId,
  interactionId,
  input,
  db = prisma,
}) {
  const existing = await db.customerInteraction.findFirst({
    where: {
      id: interactionId,
      customerId,
      ...buildScopeWhere(actor, "customerInteractions", "manage"),
    },
    select: { id: true, customerId: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "تعامل مورد نظر یافت نشد یا مجوز ویرایش آن را ندارید.",
    };
  }

  const data = {};
  if (input.type !== undefined) data.type = input.type;
  if (input.title !== undefined) data.title = input.title;
  if (input.note !== undefined) data.note = input.note;

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.customerInteraction.update({
      where: { id: existing.id },
      data,
      include: INTERACTION_INCLUDE,
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "interaction",
        title: "تعامل مشتری ویرایش شد",
        description: `تعامل «${row.title}» به‌روزرسانی شد.`,
        targetType: "customer",
        targetId: existing.customerId,
      },
    });

    return row;
  });

  return { ok: true, interaction: serializeInteraction(updated) };
}

export async function deleteCustomerInteraction({
  actor,
  customerId,
  interactionId,
  db = prisma,
}) {
  const existing = await db.customerInteraction.findFirst({
    where: {
      id: interactionId,
      customerId,
      ...buildScopeWhere(actor, "customerInteractions", "manage"),
    },
    select: { id: true, customerId: true, title: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "تعامل مورد نظر یافت نشد یا مجوز حذف آن را ندارید.",
    };
  }

  await db.$transaction(async (tx) => {
    await tx.customerInteraction.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "interaction",
        title: "تعامل مشتری حذف شد",
        description: `تعامل «${existing.title}» حذف شد.`,
        targetType: "customer",
        targetId: existing.customerId,
      },
    });
  });

  return { ok: true, deletedId: existing.id };
}
