import { prisma } from "../db/prisma.js";
import { buildScopeWhere } from "../auth/permissions.js";
import {
  buildPaginationMeta,
  isSafeImageUrl,
  resolveAssignableMember,
  serializeProperty,
  toBigIntOrNull,
} from "./crm-helpers.js";

const PROPERTY_INCLUDE = {
  images: { orderBy: { sortOrder: "asc" } },
  agent: {
    select: {
      id: true,
      title: true,
      role: true,
      status: true,
      user: { select: { name: true, phone: true } },
    },
  },
};

function sanitizeImagesInput(images) {
  if (!Array.isArray(images)) return [];
  const cleaned = [];
  for (let i = 0; i < Math.min(images.length, 12); i += 1) {
    const item = images[i];
    const url = typeof item === "string" ? item.trim() : String(item?.url || "").trim();
    const caption =
      typeof item === "object" && item?.caption ? String(item.caption).trim().slice(0, 160) : null;
    if (isSafeImageUrl(url)) {
      cleaned.push({ url, sortOrder: cleaned.length, caption });
    }
  }
  return cleaned;
}

function buildOrderBy(sort) {
  switch (sort) {
    case "price-asc":
      return [{ price: "asc" }, { deposit: "asc" }, { createdAt: "desc" }];
    case "price-desc":
      return [{ price: "desc" }, { deposit: "desc" }, { createdAt: "desc" }];
    case "area-desc":
      return [{ area: "desc" }, { createdAt: "desc" }];
    case "newest":
    default:
      return [{ createdAt: "desc" }];
  }
}

export async function generateNextPropertyCode(tx, workspaceId) {
  const existing = await tx.property.findMany({
    where: { workspaceId },
    select: { code: true },
  });
  let maxNumber = 1041;
  for (const row of existing) {
    const digits = Number.parseInt(String(row.code || "").replace(/\D/g, ""), 10);
    if (Number.isFinite(digits) && digits > maxNumber) {
      maxNumber = digits;
    }
  }
  return `MF-${String(maxNumber + 1).padStart(4, "0")}`;
}

export async function listProperties({
  actor,
  filters = {},
  page = 1,
  pageSize = 20,
  db = prisma,
}) {
  const where = {
    ...buildScopeWhere(actor, "properties", "view"),
  };

  if (filters.dealType) where.dealType = filters.dealType;
  if (filters.propertyType) where.propertyType = filters.propertyType;
  if (filters.status) {
    where.status = filters.status;
  } else if (filters.activeOnly) {
    where.status = "active";
  }
  if (filters.district) where.district = filters.district;

  if (filters.minArea || filters.maxArea) {
    where.area = {};
    if (filters.minArea) where.area.gte = Number(filters.minArea);
    if (filters.maxArea) where.area.lte = Number(filters.maxArea);
  }
  if (filters.minBedrooms) {
    where.bedrooms = { gte: Number(filters.minBedrooms) };
  }
  if (filters.maxBudget) {
    const budget = toBigIntOrNull(filters.maxBudget);
    if (budget !== null) {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { dealType: "sale", price: { lte: budget } },
            { dealType: "rent", deposit: { lte: budget } },
          ],
        },
      ];
    }
  }
  if (filters.q) {
    const q = String(filters.q).trim();
    if (q) {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { code: { contains: q, mode: "insensitive" } },
            { district: { contains: q, mode: "insensitive" } },
            { city: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
          ],
        },
      ];
    }
  }

  const skip = (page - 1) * pageSize;
  const [total, rows] = await Promise.all([
    db.property.count({ where }),
    db.property.findMany({
      where,
      include: PROPERTY_INCLUDE,
      orderBy: buildOrderBy(filters.sort),
      skip,
      take: pageSize,
    }),
  ]);

  return {
    items: rows.map(serializeProperty),
    pagination: buildPaginationMeta({ page, pageSize, total }),
  };
}

export async function getPropertyById({ actor, propertyId, db = prisma }) {
  const row = await db.property.findFirst({
    where: {
      id: propertyId,
      ...buildScopeWhere(actor, "properties", "view"),
    },
    include: PROPERTY_INCLUDE,
  });

  if (!row) {
    return { ok: false, status: 404, code: "NOT_FOUND", error: "فایل ملکی مورد نظر یافت نشد." };
  }

  return { ok: true, property: serializeProperty(row) };
}

export async function createProperty({ actor, input, db = prisma }) {
  const assignee = await resolveAssignableMember({
    db,
    actor,
    resource: "properties",
    requestedMemberId: input.agentId,
  });
  if (!assignee.ok) return assignee;

  const images = sanitizeImagesInput(input.images);
  const price = input.dealType === "sale" ? toBigIntOrNull(input.price) : null;
  const deposit = input.dealType === "rent" ? toBigIntOrNull(input.deposit) : null;
  const monthlyRent = input.dealType === "rent" ? toBigIntOrNull(input.monthlyRent) : null;

  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const created = await db.$transaction(async (tx) => {
        let defaultStatus = input.status;
        if (!defaultStatus) {
          const ws = await tx.workspace.findUnique({
            where: { id: actor.workspaceId },
            select: { defaultPropertyStatus: true },
          });
          defaultStatus = ws?.defaultPropertyStatus || "active";
        }

        const code = await generateNextPropertyCode(tx, actor.workspaceId);
        const property = await tx.property.create({
          data: {
            workspaceId: actor.workspaceId,
            agentId: assignee.memberId,
            code,
            title: input.title,
            description: input.description || "",
            dealType: input.dealType,
            propertyType: input.propertyType,
            status: defaultStatus,
            city: input.city || "تهران",
            district: input.district,
            address: input.address || "",
            area: input.area,
            landArea: input.landArea ?? null,
            bedrooms: input.bedrooms ?? 0,
            bathrooms: input.bathrooms ?? 0,
            yearBuilt: input.yearBuilt ?? null,
            floor: input.floor ?? null,
            totalFloors: input.totalFloors ?? null,
            parking: input.parking ?? 0,
            hasElevator: Boolean(input.hasElevator),
            hasStorage: Boolean(input.hasStorage),
            price,
            deposit,
            monthlyRent,
            amenities: Array.isArray(input.amenities) ? input.amenities : [],
            images: images.length
              ? {
                  create: images.map((img) => ({
                    url: img.url,
                    sortOrder: img.sortOrder,
                    caption: img.caption,
                  })),
                }
              : undefined,
          },
          include: PROPERTY_INCLUDE,
        });

        await tx.activityLog.create({
          data: {
            workspaceId: actor.workspaceId,
            actorId: actor.id,
            type: "property",
            title: "فایل جدید ثبت شد",
            description: `«${property.title}» با کد ${property.code} ثبت شد.`,
            targetType: "property",
            targetId: property.id,
          },
        });

        return property;
      });

      return { ok: true, property: serializeProperty(created) };
    } catch (error) {
      if (error?.code === "P2002" && attempt < maxAttempts) {
        continue;
      }
      throw error;
    }
  }

  return {
    ok: false,
    status: 409,
    code: "CODE_CONFLICT",
    error: "تخصیص کد یکتای ملک با تداخل مواجه شد. لطفاً دوباره تلاش کنید.",
  };
}

export async function updateProperty({ actor, propertyId, input, db = prisma }) {
  const existing = await db.property.findFirst({
    where: {
      id: propertyId,
      ...buildScopeWhere(actor, "properties", "manage"),
    },
    select: { id: true, workspaceId: true, dealType: true, title: true, status: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "فایل ملکی یافت نشد یا مجوز ویرایش آن را ندارید.",
    };
  }

  let nextAgentId;
  if (input.agentId !== undefined) {
    const assignee = await resolveAssignableMember({
      db,
      actor,
      resource: "properties",
      requestedMemberId: input.agentId,
    });
    if (!assignee.ok) return assignee;
    nextAgentId = assignee.memberId;
  }

  const nextDealType = input.dealType ?? existing.dealType;
  const data = {};
  const scalarFields = [
    "title",
    "description",
    "dealType",
    "propertyType",
    "status",
    "city",
    "district",
    "address",
    "area",
    "landArea",
    "bedrooms",
    "bathrooms",
    "yearBuilt",
    "floor",
    "totalFloors",
    "parking",
    "hasElevator",
    "hasStorage",
    "amenities",
  ];
  for (const field of scalarFields) {
    if (input[field] !== undefined) data[field] = input[field];
  }
  if (nextAgentId !== undefined) data.agentId = nextAgentId;

  if (nextDealType === "sale") {
    if (input.price !== undefined) data.price = toBigIntOrNull(input.price);
    if (input.dealType === "sale") {
      data.deposit = null;
      data.monthlyRent = null;
    }
  } else if (nextDealType === "rent") {
    if (input.deposit !== undefined) data.deposit = toBigIntOrNull(input.deposit);
    if (input.monthlyRent !== undefined) data.monthlyRent = toBigIntOrNull(input.monthlyRent);
    if (input.dealType === "rent") {
      data.price = null;
    }
  }

  const updated = await db.$transaction(async (tx) => {
    if (Array.isArray(input.images)) {
      const cleanedImages = sanitizeImagesInput(input.images);
      await tx.propertyImage.deleteMany({ where: { propertyId: existing.id } });
      if (cleanedImages.length) {
        await tx.propertyImage.createMany({
          data: cleanedImages.map((img) => ({
            propertyId: existing.id,
            url: img.url,
            sortOrder: img.sortOrder,
            caption: img.caption,
          })),
        });
      }
    }

    const row = await tx.property.update({
      where: { id: existing.id },
      data,
      include: PROPERTY_INCLUDE,
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "property",
        title: input.status && input.status !== existing.status ? "وضعیت فایل تغییر کرد" : "فایل ویرایش شد",
        description: `اطلاعات «${row.title}» به‌روزرسانی شد.`,
        targetType: "property",
        targetId: row.id,
      },
    });

    return row;
  });

  return { ok: true, property: serializeProperty(updated) };
}

export async function archiveProperty({ actor, propertyId, db = prisma }) {
  const existing = await db.property.findFirst({
    where: {
      id: propertyId,
      ...buildScopeWhere(actor, "properties", "manage"),
    },
    select: { id: true, title: true, status: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "فایل ملکی یافت نشد یا مجوز بایگانی آن را ندارید.",
    };
  }

  if (existing.status === "archived") {
    const full = await db.property.findFirst({
      where: { id: existing.id, workspaceId: actor.workspaceId },
      include: PROPERTY_INCLUDE,
    });
    return { ok: true, alreadyArchived: true, property: serializeProperty(full) };
  }

  const archived = await db.$transaction(async (tx) => {
    const row = await tx.property.update({
      where: { id: existing.id },
      data: { status: "archived" },
      include: PROPERTY_INCLUDE,
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "property",
        title: "فایل بایگانی شد",
        description: `«${row.title}» به بایگانی منتقل شد.`,
        targetType: "property",
        targetId: row.id,
      },
    });

    return row;
  });

  return { ok: true, property: serializeProperty(archived) };
}
