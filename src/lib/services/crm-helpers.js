import { buildScopeWhere, getEffectiveScope, hasPermission } from "../auth/permissions.js";

export function canViewCustomerContact(actor, customer) {
  if (!actor || !customer) return false;
  if (actor.role === "owner") return true;
  if (!hasPermission(actor, "customers.view")) return false;
  const scope = getEffectiveScope(actor, "customers");
  if (scope?.viewScope === "workspace") return true;
  return Boolean(customer.agentId) && customer.agentId === actor.id;
}

export function canViewVisitPrivateNotes(actor, visit) {
  if (!actor || !visit) return false;
  if (actor.role === "owner") return true;
  if (hasPermission(actor, "visits.private_notes.view")) return true;
  return Boolean(visit.agentId) && visit.agentId === actor.id;
}

export function canViewTransactionPrivate(actor, transaction) {
  if (!actor || !transaction) return false;
  if (actor.role === "owner") return true;
  if (hasPermission(actor, "transactions.private.view")) return true;
  return Boolean(transaction.agentId) && transaction.agentId === actor.id;
}

export function toNumberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "bigint") return Number(value);
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function toBigIntOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "bigint") return value >= 0n ? value : null;
  const num = Math.trunc(Number(value));
  if (!Number.isFinite(num) || num < 0) return null;
  return BigInt(num);
}

export function parsePagination(searchParams, { defaultSize = 20, maxSize = 100 } = {}) {
  const rawPage = Number.parseInt(String(searchParams?.get?.("page") ?? "1"), 10);
  const rawPageSize = Number.parseInt(
    String(searchParams?.get?.("pageSize") ?? defaultSize),
    10,
  );
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const pageSize = Number.isFinite(rawPageSize)
    ? Math.max(1, Math.min(maxSize, rawPageSize))
    : defaultSize;
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function buildPaginationMeta({ page, pageSize, total }) {
  return {
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export function isSafeImageUrl(url) {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (trimmed.startsWith("/images/")) {
    return !trimmed.includes("..") && !trimmed.startsWith("//");
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function serializeAgentSummary(member) {
  if (!member) return null;
  return {
    id: member.id,
    name: member.user?.name || member.name || "مشاور",
    title: member.title || null,
    phone: member.user?.phone || member.phone || null,
    role: member.role || null,
    status: member.status || null,
  };
}

export function serializeProperty(row) {
  if (!row) return null;
  const sortedImages = Array.isArray(row.images)
    ? [...row.images].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    : [];

  return {
    id: row.id,
    workspaceId: row.workspaceId,
    agentId: row.agentId || null,
    agent: row.agent ? serializeAgentSummary(row.agent) : null,
    code: row.code,
    title: row.title,
    description: row.description || "",
    dealType: row.dealType,
    propertyType: row.propertyType,
    status: row.status,
    city: row.city || "تهران",
    district: row.district,
    address: row.address || "",
    area: row.area,
    landArea: row.landArea ?? null,
    bedrooms: row.bedrooms ?? 0,
    bathrooms: row.bathrooms ?? 0,
    yearBuilt: row.yearBuilt ?? null,
    floor: row.floor ?? null,
    totalFloors: row.totalFloors ?? null,
    parking: row.parking ?? 0,
    hasElevator: Boolean(row.hasElevator),
    hasStorage: Boolean(row.hasStorage),
    price: toNumberOrNull(row.price),
    deposit: toNumberOrNull(row.deposit),
    monthlyRent: toNumberOrNull(row.monthlyRent),
    amenities: Array.isArray(row.amenities) ? row.amenities : [],
    images: sortedImages.map((img) => (typeof img === "string" ? img : img.url)),
    imageItems: sortedImages.map((img, index) =>
      typeof img === "string"
        ? { id: null, url: img, sortOrder: index, caption: null }
        : {
            id: img.id,
            url: img.url,
            sortOrder: img.sortOrder ?? index,
            caption: img.caption || null,
          },
    ),
    viewsCount: row.viewsCount ?? 0,
    inquiriesCount: row.inquiriesCount ?? 0,
    views: row.viewsCount ?? 0,
    inquiries: row.inquiriesCount ?? 0,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

export function serializeRequirement(row) {
  if (!row) return null;
  return {
    id: row.id,
    customerId: row.customerId,
    title: row.title || "",
    isPrimary: Boolean(row.isPrimary),
    dealType: row.dealType,
    propertyType: row.propertyType,
    budgetMax: toNumberOrNull(row.budgetMax),
    depositMax: toNumberOrNull(row.depositMax),
    monthlyRentMax: toNumberOrNull(row.monthlyRentMax),
    locations: Array.isArray(row.locations) ? row.locations : [],
    minArea: row.minArea ?? 0,
    minBedrooms: row.minBedrooms ?? 0,
    mustHave: Array.isArray(row.mustHave) ? row.mustHave : [],
    note: row.note || "",
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

export function serializeCustomerRole(row) {
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    source: row.source || "manual",
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  };
}

export function serializeCustomerPhone(row) {
  if (!row) return null;
  return {
    id: row.id,
    phone: row.phone,
    phoneNormalized: row.phoneNormalized,
    label: row.label || "",
    notes: row.notes || "",
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  };
}

export function serializePropertyRelationship(
  row,
  { includeCustomerName = true, includeCustomerPhone = true, includeNotes = true } = {},
) {
  if (!row) return null;
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    propertyId: row.propertyId,
    customerId: row.customerId,
    relationshipType: row.relationshipType,
    sharePercent: row.sharePercent ?? null,
    isPrimary: Boolean(row.isPrimary),
    ...(includeNotes ? { notes: row.notes || "" } : {}),
    startedAt: row.startedAt instanceof Date ? row.startedAt.toISOString() : row.startedAt,
    endedAt: row.endedAt instanceof Date ? row.endedAt.toISOString() : row.endedAt || null,
    isActive: !row.endedAt,
    property: row.property
      ? {
          id: row.property.id,
          code: row.property.code,
          title: row.property.title,
          dealType: row.property.dealType,
          propertyType: row.property.propertyType,
          status: row.property.status,
          city: row.property.city || "تهران",
          district: row.property.district,
          area: row.property.area,
          price: toNumberOrNull(row.property.price),
          deposit: toNumberOrNull(row.property.deposit),
          monthlyRent: toNumberOrNull(row.property.monthlyRent),
          agent: row.property.agent ? serializeAgentSummary(row.property.agent) : null,
          createdAt:
            row.property.createdAt instanceof Date
              ? row.property.createdAt.toISOString()
              : row.property.createdAt,
        }
      : undefined,
    customer: row.customer
      ? {
          id: row.customer.id,
          ...(includeCustomerName ? { name: row.customer.name } : {}),
          ...(includeCustomerPhone ? { phone: row.customer.phone } : {}),
        }
      : undefined,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

export function serializeVisitItem(
  row,
  { includePrivateNotes = false, purchasedPropertyIds = null } = {},
) {
  if (!row) return null;
  return {
    id: row.id,
    visitId: row.visitId,
    propertyId: row.propertyId,
    interestLevel: row.interestLevel,
    decision: row.decision,
    feedback: row.feedback || "",
    ...(includePrivateNotes ? { privateNotes: row.privateNotes || "" } : {}),
    nextStep: row.nextStep || "",
    sortOrder: row.sortOrder ?? 0,
    eventuallyPurchased: purchasedPropertyIds ? purchasedPropertyIds.has(row.propertyId) : false,
    property: row.property
      ? {
          id: row.property.id,
          code: row.property.code,
          title: row.property.title,
          dealType: row.property.dealType,
          propertyType: row.property.propertyType,
          status: row.property.status,
          district: row.property.district,
          area: row.property.area,
          price: toNumberOrNull(row.property.price),
          deposit: toNumberOrNull(row.property.deposit),
          monthlyRent: toNumberOrNull(row.property.monthlyRent),
        }
      : null,
    followups: Array.isArray(row.followups)
      ? row.followups.map((f) => ({
          id: f.id,
          title: f.title,
          status: f.status,
          dueDate: f.dueDate,
          dueTime: f.dueTime,
        }))
      : undefined,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

export function serializeVisit(
  row,
  { includePrivateNotes = false, includeCustomerPhone = true, purchasedPropertyIds = null } = {},
) {
  if (!row) return null;
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    customerId: row.customerId,
    agentId: row.agentId || null,
    agent: row.agent ? serializeAgentSummary(row.agent) : null,
    customer: row.customer
      ? {
          id: row.customer.id,
          name: row.customer.name,
          ...(includeCustomerPhone ? { phone: row.customer.phone } : {}),
          status: row.customer.status,
        }
      : undefined,
    visitedAt: row.visitedAt instanceof Date ? row.visitedAt.toISOString() : row.visitedAt,
    status: row.status,
    overallFeedback: row.overallFeedback || "",
    ...(includePrivateNotes ? { privateNotes: row.privateNotes || "" } : {}),
    cancelledAt: row.cancelledAt instanceof Date ? row.cancelledAt.toISOString() : row.cancelledAt || null,
    cancellationReason: row.cancellationReason || null,
    items: Array.isArray(row.items)
      ? [...row.items]
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
          .map((item) =>
            serializeVisitItem(item, { includePrivateNotes, purchasedPropertyIds }),
          )
      : [],
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

export function serializeTransactionParty(
  row,
  { includeCustomerName = true, includeCustomerPhone = true, includeNotes = true } = {},
) {
  if (!row) return null;
  return {
    id: row.id,
    transactionId: row.transactionId,
    customerId: row.customerId,
    role: row.role,
    isPrimary: Boolean(row.isPrimary),
    sharePercent: row.sharePercent ?? null,
    ...(includeNotes ? { notes: row.notes || "" } : {}),
    customer: row.customer
      ? {
          id: row.customer.id,
          ...(includeCustomerName ? { name: row.customer.name } : {}),
          ...(includeCustomerPhone ? { phone: row.customer.phone } : {}),
        }
      : undefined,
  };
}

export function serializeTransaction(
  row,
  {
    includePrivateNotes = false,
    includeFinancials = true,
    partyPhoneResolver = null,
    includeCustomerPhone = true,
  } = {},
) {
  if (!row) return null;
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    propertyId: row.propertyId,
    agentId: row.agentId || null,
    agent: row.agent ? serializeAgentSummary(row.agent) : null,
    property: row.property
      ? {
          id: row.property.id,
          code: row.property.code,
          title: row.property.title,
          dealType: row.property.dealType,
          propertyType: row.property.propertyType,
          status: row.property.status,
          district: row.property.district,
          area: row.property.area,
        }
      : undefined,
    dealType: row.dealType,
    status: row.status,
    transactionDate:
      row.transactionDate instanceof Date ? row.transactionDate.toISOString() : row.transactionDate,
    ...(includeFinancials
      ? {
          finalPrice: toNumberOrNull(row.finalPrice),
          finalDeposit: toNumberOrNull(row.finalDeposit),
          finalMonthlyRent: toNumberOrNull(row.finalMonthlyRent),
        }
      : {}),
    ...(includePrivateNotes
      ? {
          commissionAmount: toNumberOrNull(row.commissionAmount),
          notes: row.notes || "",
        }
      : {}),
    contractRef: row.contractRef || null,
    reversalReason: row.reversalReason || null,
    reversedAt: row.reversedAt instanceof Date ? row.reversedAt.toISOString() : row.reversedAt || null,
    parties: Array.isArray(row.parties)
      ? row.parties.map((p) => {
          const canSeeContact = partyPhoneResolver
            ? Boolean(partyPhoneResolver(p.customer))
            : includeCustomerPhone;
          return serializeTransactionParty(p, {
            includeCustomerName: true,
            includeCustomerPhone: canSeeContact,
            includeNotes: includePrivateNotes,
          });
        })
      : [],
    completedAt: row.completedAt instanceof Date ? row.completedAt.toISOString() : row.completedAt || null,
    cancelledAt: row.cancelledAt instanceof Date ? row.cancelledAt.toISOString() : row.cancelledAt || null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

export function serializeInteraction(row) {
  if (!row) return null;
  const createdAtIso =
    row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt;
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    customerId: row.customerId,
    propertyId: row.propertyId || null,
    property: row.property
      ? {
          id: row.property.id,
          code: row.property.code,
          title: row.property.title,
          district: row.property.district,
        }
      : null,
    actorId: row.actorId || null,
    actor: row.actor ? serializeAgentSummary(row.actor) : null,
    by: row.actorId || null,
    type: row.type,
    title: row.title,
    note: row.note || "",
    at: createdAtIso,
    createdAt: createdAtIso,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

export function serializeCustomer(row) {
  if (!row) return null;
  const lastContactIso =
    row.lastContactAt instanceof Date ? row.lastContactAt.toISOString() : row.lastContactAt;
  const requirementsArray = Array.isArray(row.requirements)
    ? row.requirements
    : row.requirements
      ? [row.requirements]
      : [];
  const primaryRequirement =
    requirementsArray.find((req) => req.isPrimary) || requirementsArray[0] || null;

  return {
    id: row.id,
    workspaceId: row.workspaceId,
    agentId: row.agentId || null,
    agent: row.agent ? serializeAgentSummary(row.agent) : null,
    name: row.name,
    phone: row.phone,
    phoneNormalized: row.phoneNormalized || null,
    email: row.email || null,
    status: row.status,
    priority: row.priority,
    source: row.source || "ثبت دستی",
    tags: Array.isArray(row.tags) ? row.tags : [],
    notes: row.notes || "",
    lastContactAt: lastContactIso,
    lastContact: lastContactIso,
    archivedAt: row.archivedAt instanceof Date ? row.archivedAt.toISOString() : row.archivedAt || null,
    roles: Array.isArray(row.roles) ? row.roles.map(serializeCustomerRole) : undefined,
    extraPhones: Array.isArray(row.extraPhones)
      ? row.extraPhones.map(serializeCustomerPhone)
      : undefined,
    requirements: primaryRequirement ? serializeRequirement(primaryRequirement) : null,
    requirementsList: requirementsArray.map(serializeRequirement),
    interactions: Array.isArray(row.interactions)
      ? row.interactions.map(serializeInteraction)
      : undefined,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

export function serializeFollowUp(row) {
  if (!row) return null;
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    customerId: row.customerId,
    customer: row.customer
      ? {
          id: row.customer.id,
          name: row.customer.name,
          phone: row.customer.phone,
          status: row.customer.status,
        }
      : null,
    propertyId: row.propertyId || null,
    property: row.property
      ? {
          id: row.property.id,
          code: row.property.code,
          title: row.property.title,
          district: row.property.district,
        }
      : null,
    visitItemId: row.visitItemId || null,
    visitItem: row.visitItem
      ? {
          id: row.visitItem.id,
          visitId: row.visitItem.visitId,
          propertyId: row.visitItem.propertyId,
          decision: row.visitItem.decision,
          interestLevel: row.visitItem.interestLevel,
        }
      : null,
    assigneeId: row.assigneeId || null,
    assignee: row.assignee ? serializeAgentSummary(row.assignee) : null,
    title: row.title,
    type: row.type,
    priority: row.priority,
    status: row.status,
    dueDate: row.dueDate,
    dueTime: row.dueTime || "10:00",
    note: row.note || "",
    completedAt: row.completedAt instanceof Date ? row.completedAt.toISOString() : row.completedAt || null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

export function serializePublicPropertyShare(share) {
  if (!share || !share.property) return null;
  const property = share.property;
  const sortedImages = Array.isArray(property.images)
    ? [...property.images].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    : [];

  // Strict allowlist: NEVER include exact address, customer data, interactions,
  // follow-ups, internal notes, or private workspace settings.
  return {
    shareId: share.id,
    showAgentContact: Boolean(share.showAgentContact),
    expiresAt: share.expiresAt instanceof Date ? share.expiresAt.toISOString() : share.expiresAt || null,
    workspace: share.workspace
      ? {
          name: share.workspace.name,
          city: share.workspace.city || null,
        }
      : null,
    property: {
      code: property.code,
      title: property.title,
      description: property.description || "",
      dealType: property.dealType,
      propertyType: property.propertyType,
      status: property.status,
      city: property.city || "تهران",
      district: property.district,
      area: property.area,
      landArea: property.landArea ?? null,
      bedrooms: property.bedrooms ?? 0,
      bathrooms: property.bathrooms ?? 0,
      yearBuilt: property.yearBuilt ?? null,
      floor: property.floor ?? null,
      totalFloors: property.totalFloors ?? null,
      parking: property.parking ?? 0,
      hasElevator: Boolean(property.hasElevator),
      hasStorage: Boolean(property.hasStorage),
      price: toNumberOrNull(property.price),
      deposit: toNumberOrNull(property.deposit),
      monthlyRent: toNumberOrNull(property.monthlyRent),
      amenities: Array.isArray(property.amenities) ? property.amenities : [],
      images: sortedImages.map((img) => (typeof img === "string" ? img : img.url)),
    },
    agent: share.showAgentContact && property.agent
      ? {
          name: property.agent.user?.name || "مشاور پاسخگو",
          title: property.agent.title || "مشاور املاک",
          phone: property.agent.user?.phone || null,
        }
      : null,
  };
}

export async function resolveAssignableMember({ db, actor, resource, requestedMemberId }) {
  // Never trust client-provided assignee/agentId without authorization and workspace checks.
  if (!requestedMemberId || requestedMemberId === actor.id) {
    return { ok: true, memberId: actor.id };
  }

  const effective = getEffectiveScope(actor, resource);
  if (actor.role !== "owner" && effective?.manageScope !== "workspace") {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN_ASSIGNMENT",
      error: "شما مجوز ثبت یا ارجاع این مورد برای مشاور دیگر را ندارید.",
    };
  }

  const target = await db.workspaceMember.findFirst({
    where: {
      id: requestedMemberId,
      workspaceId: actor.workspaceId,
      status: "active",
    },
    select: { id: true },
  });

  if (!target) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_ASSIGNEE",
      error: "مشاور انتخاب‌شده در این فضای کاری فعال نیست.",
    };
  }

  return { ok: true, memberId: target.id };
}

export function buildScopedWhereForActor(actor, resource, mode = "view", extra = {}) {
  const scopeWhere = buildScopeWhere(actor, resource, mode);
  return { ...extra, ...scopeWhere };
}
