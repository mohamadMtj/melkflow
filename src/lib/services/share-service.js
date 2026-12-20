import { prisma } from "../db/prisma.js";
import { buildScopeWhere } from "../auth/permissions.js";
import { generateOpaqueToken, hashToken } from "../auth/crypto.js";
import { consumeRateLimit } from "../auth/rate-limit.js";
import { serializePublicPropertyShare } from "./crm-helpers.js";

const DEFAULT_SHARE_TTL_DAYS = 30;

export async function createPropertyShare({
  actor,
  propertyId,
  showAgentContact = true,
  expiresInDays = DEFAULT_SHARE_TTL_DAYS,
  db = prisma,
}) {
  const property = await db.property.findFirst({
    where: {
      id: propertyId,
      ...buildScopeWhere(actor, "properties", "view"),
    },
    select: { id: true, workspaceId: true, title: true, code: true, status: true },
  });

  if (!property) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "فایل ملکی یافت نشد یا به آن دسترسی ندارید.",
    };
  }

  if (property.status === "draft" || property.status === "archived") {
    return {
      ok: false,
      status: 409,
      code: "PROPERTY_NOT_SHAREABLE",
      error: "فایل‌های پیش‌نویس یا بایگانی‌شده قابل اشتراک‌گذاری عمومی نیستند.",
    };
  }

  // Always mint a brand-new opaque token; never revoke prior active links automatically.
  const rawToken = generateOpaqueToken(24);
  const tokenHash = hashToken(rawToken);
  const expiresAt =
    expiresInDays && Number(expiresInDays) > 0
      ? new Date(Date.now() + Math.min(365, Number(expiresInDays)) * 24 * 60 * 60 * 1000)
      : null;

  const share = await db.$transaction(async (tx) => {
    const created = await tx.propertyShare.create({
      data: {
        workspaceId: actor.workspaceId,
        propertyId: property.id,
        createdById: actor.id,
        tokenHash,
        isActive: true,
        showAgentContact: Boolean(showAgentContact),
        expiresAt,
      },
      select: {
        id: true,
        propertyId: true,
        isActive: true,
        showAgentContact: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "property",
        title: "لینک اشتراک‌گذاری عمومی ساخته شد",
        description: `لینک معرفی عمومی برای «${property.title}» ایجاد شد.`,
        targetType: "property",
        targetId: property.id,
      },
    });

    return created;
  });

  return {
    ok: true,
    share,
    token: rawToken,
    sharePath: `/p/${rawToken}`,
  };
}

export async function listPropertyShares({ actor, propertyId, db = prisma }) {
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
      error: "فایل ملکی یافت نشد.",
    };
  }

  const shares = await db.propertyShare.findMany({
    where: {
      workspaceId: actor.workspaceId,
      propertyId: property.id,
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      isActive: true,
      showAgentContact: true,
      expiresAt: true,
      revokedAt: true,
      createdAt: true,
      _count: { select: { views: true } },
    },
  });

  return {
    ok: true,
    shares: shares.map((item) => ({
      id: item.id,
      isActive: item.isActive,
      showAgentContact: item.showAgentContact,
      expiresAt: item.expiresAt instanceof Date ? item.expiresAt.toISOString() : item.expiresAt,
      revokedAt: item.revokedAt instanceof Date ? item.revokedAt.toISOString() : item.revokedAt,
      createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : item.createdAt,
      viewsCount: item._count?.views ?? 0,
    })),
  };
}

export async function revokePropertyShare({ actor, propertyId, shareId, db = prisma }) {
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
      error: "فایل ملکی یافت نشد یا مجوز مدیریت لینک‌های آن را ندارید.",
    };
  }

  const existing = await db.propertyShare.findFirst({
    where: {
      id: shareId,
      propertyId: property.id,
      workspaceId: actor.workspaceId,
    },
    select: { id: true, isActive: true, revokedAt: true },
  });

  if (!existing) {
    return { ok: false, status: 404, code: "NOT_FOUND", error: "لینک اشتراک‌گذاری یافت نشد." };
  }

  if (!existing.isActive && existing.revokedAt) {
    return { ok: true, alreadyRevoked: true, shareId: existing.id };
  }

  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.propertyShare.update({
      where: { id: existing.id },
      data: { isActive: false, revokedAt: now },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "property",
        title: "لینک اشتراک‌گذاری لغو شد",
        description: `لینک معرفی عمومی «${property.title}» باطل شد.`,
        targetType: "property",
        targetId: property.id,
      },
    });
  });

  return { ok: true, shareId: existing.id, revokedAt: now.toISOString() };
}

export function isShareCurrentlyValid(share, now = new Date()) {
  if (!share) return false;
  if (!share.isActive) return false;
  if (share.revokedAt) return false;
  if (share.expiresAt && new Date(share.expiresAt) <= now) return false;
  if (!share.property) return false;
  if (share.property.status === "archived" || share.property.status === "draft") return false;
  return true;
}

export async function resolvePublicPropertyShare({
  rawToken,
  viewerIdentifier = "anonymous",
  referrer = null,
  recordView = true,
  now = new Date(),
  db = prisma,
}) {
  if (typeof rawToken !== "string" || rawToken.trim().length < 16) {
    return { ok: false, status: 404, code: "NOT_FOUND", error: "لینک معرفی ملک معتبر نیست." };
  }

  const tokenHash = hashToken(rawToken.trim());
  const share = await db.propertyShare.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      workspaceId: true,
      propertyId: true,
      isActive: true,
      showAgentContact: true,
      expiresAt: true,
      revokedAt: true,
      workspace: {
        select: { name: true, city: true },
      },
      property: {
        select: {
          id: true,
          code: true,
          title: true,
          description: true,
          dealType: true,
          propertyType: true,
          status: true,
          city: true,
          district: true,
          // Exact `address` is intentionally excluded from the query!
          area: true,
          landArea: true,
          bedrooms: true,
          bathrooms: true,
          yearBuilt: true,
          floor: true,
          totalFloors: true,
          parking: true,
          hasElevator: true,
          hasStorage: true,
          price: true,
          deposit: true,
          monthlyRent: true,
          amenities: true,
          images: {
            orderBy: { sortOrder: "asc" },
            select: { url: true, sortOrder: true },
          },
          agent: {
            select: {
              title: true,
              user: { select: { name: true, phone: true } },
            },
          },
        },
      },
    },
  });

  if (!isShareCurrentlyValid(share, now)) {
    return {
      ok: false,
      status: 404,
      code: "SHARE_UNAVAILABLE",
      error: "لینک معرفی ملک معتبر نیست یا منقضی شده است.",
    };
  }

  if (recordView) {
    const viewerHash = hashToken(`${share.id}:${viewerIdentifier}`);
    try {
      await db.$transaction(async (tx) => {
        await tx.propertyView.create({
          data: {
            workspaceId: share.workspaceId,
            propertyId: share.propertyId,
            shareId: share.id,
            viewerHash,
            referrer: referrer ? String(referrer).slice(0, 300) : null,
          },
        });
        await tx.property.update({
          where: { id: share.propertyId },
          data: { viewsCount: { increment: 1 } },
        });
      });
    } catch {
      // View analytics must never prevent displaying a valid shared property.
    }
  }

  return {
    ok: true,
    data: serializePublicPropertyShare(share),
  };
}

export async function submitPublicInquiry({
  rawToken,
  name,
  phone,
  note = "",
  ip = "direct",
  rateLimitStore,
  now = new Date(),
  db = prisma,
}) {
  if (typeof rawToken !== "string" || rawToken.trim().length < 16) {
    return { ok: false, status: 404, code: "NOT_FOUND", error: "لینک معرفی ملک معتبر نیست." };
  }

  const limit = await consumeRateLimit({
    scope: "public_inquiry",
    ip,
    identifier: rawToken.trim().slice(0, 12),
    windowMs: 15 * 60 * 1000,
    max: 5,
    now,
    store: rateLimitStore,
  });

  if (!limit.allowed) {
    return {
      ok: false,
      status: 429,
      code: "RATE_LIMITED",
      error: "تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.",
    };
  }

  const tokenHash = hashToken(rawToken.trim());
  const result = await db.$transaction(async (tx) => {
    const share = await tx.propertyShare.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        workspaceId: true,
        propertyId: true,
        isActive: true,
        expiresAt: true,
        revokedAt: true,
        property: {
          select: {
            id: true,
            code: true,
            title: true,
            dealType: true,
            propertyType: true,
            district: true,
            status: true,
            agentId: true,
          },
        },
      },
    });

    if (!isShareCurrentlyValid(share, now)) {
      return {
        ok: false,
        status: 404,
        code: "SHARE_UNAVAILABLE",
        error: "لینک معرفی ملک معتبر نیست یا منقضی شده است.",
      };
    }

    const cleanName = String(name || "").trim();
    const cleanPhone = String(phone || "").trim();
    const cleanNote = String(note || "").trim();

    const customer = await tx.customer.create({
      data: {
        workspaceId: share.workspaceId,
        agentId: share.property.agentId || null,
        name: cleanName,
        phone: cleanPhone,
        status: "lead",
        priority: "medium",
        source: "لینک عمومی ملک",
        tags: ["درخواست بازدید عمومی"],
        notes: cleanNote,
        lastContactAt: now,
        requirements: {
          create: {
            dealType: share.property.dealType,
            propertyType: share.property.propertyType,
            locations: share.property.district ? [share.property.district] : [],
            note: cleanNote,
          },
        },
      },
      select: { id: true, name: true },
    });

    const interaction = await tx.customerInteraction.create({
      data: {
        workspaceId: share.workspaceId,
        customerId: customer.id,
        propertyId: share.property.id,
        actorId: null,
        type: "note",
        title: `درخواست بازدید از لینک عمومی (${share.property.code})`,
        note:
          cleanNote ||
          `درخواست هماهنگی بازدید برای «${share.property.title}» از صفحه عمومی ملک ثبت شد.`,
      },
      select: { id: true },
    });

    await tx.property.update({
      where: { id: share.property.id },
      data: { inquiriesCount: { increment: 1 } },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: share.workspaceId,
        actorId: null,
        type: "customer",
        title: "درخواست بازدید عمومی ثبت شد",
        description: `درخواست جدید برای «${share.property.title}» از صفحه عمومی ثبت شد.`,
        targetType: "property",
        targetId: share.property.id,
      },
    });

    return {
      ok: true,
      customerId: customer.id,
      interactionId: interaction.id,
    };
  });

  return result;
}
