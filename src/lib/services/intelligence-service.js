import { prisma } from "../db/prisma.js";
import { buildScopeWhere, getEffectiveScope, hasPermission } from "../auth/permissions.js";
import { toDateKey } from "../dates.js";
import { INTELLIGENCE_CONFIG } from "../intelligence/constants.js";
import {
  evaluateDataQualityWarnings,
  evaluateFollowUpAlerts,
  evaluateIntelligenceMatch,
  evaluatePriorityCustomer,
  evaluateSalesOpportunities,
  evaluateStaleProperties,
} from "../intelligence/evaluators.js";

function canFilterWorkspaceResource(actor, resource) {
  if (!actor) return false;
  if (actor.role === "owner") return true;
  return getEffectiveScope(actor, resource)?.viewScope === "workspace";
}

function applyPriorityFilter(items, priority, field = "severity") {
  if (!priority || priority === "all") return items;
  return items.filter((item) => item[field] === priority);
}

function filterByAgent(items, agentId) {
  if (!agentId) return items;
  return items.filter((item) => item.agentId === agentId);
}

export async function getIntelligenceDashboard({
  actor,
  periodDays = INTELLIGENCE_CONFIG.defaultPeriodDays,
  priority = "all",
  agentId = null,
  limit = INTELLIGENCE_CONFIG.defaultLimit,
  now = new Date(),
  db = prisma,
}) {
  const safeDays = INTELLIGENCE_CONFIG.allowedPeriodDays.includes(periodDays)
    ? periodDays
    : INTELLIGENCE_CONFIG.defaultPeriodDays;
  const safeLimit = Math.max(1, Math.min(INTELLIGENCE_CONFIG.maxLimit, Math.trunc(limit || INTELLIGENCE_CONFIG.defaultLimit)));
  const todayDateKey = toDateKey(now);
  const periodStart = new Date(now.getTime() - safeDays * 86_400_000);

  const canViewCustomers = hasPermission(actor, "customers.view");
  const canViewProperties = hasPermission(actor, "properties.view");
  const canViewOwners = hasPermission(actor, "properties.owners.view");
  const canViewVisits = hasPermission(actor, "visits.view");
  const canViewTransactions = hasPermission(actor, "transactions.view");
  const canViewFollowups = hasPermission(actor, "followups.view");
  const canCrossMatch = canViewCustomers && canViewProperties;

  const canFilterAgents =
    canFilterWorkspaceResource(actor, "customers") ||
    canFilterWorkspaceResource(actor, "properties") ||
    canFilterWorkspaceResource(actor, "visits") ||
    canFilterWorkspaceResource(actor, "transactions") ||
    canFilterWorkspaceResource(actor, "followups");

  const effectiveAgentFilter = agentId && canFilterAgents ? agentId : null;

  const custWhere = canViewCustomers
    ? {
        ...buildScopeWhere(actor, "customers", "view"),
        archivedAt: null,
        ...(effectiveAgentFilter && canFilterWorkspaceResource(actor, "customers")
          ? { agentId: effectiveAgentFilter }
          : {}),
      }
    : null;

  const propWhere = canViewProperties
    ? {
        ...buildScopeWhere(actor, "properties", "view"),
        status: { not: "archived" },
        ...(effectiveAgentFilter && canFilterWorkspaceResource(actor, "properties")
          ? { agentId: effectiveAgentFilter }
          : {}),
      }
    : null;

  const visitWhere = canViewVisits
    ? {
        ...buildScopeWhere(actor, "visits", "view"),
        ...(effectiveAgentFilter && canFilterWorkspaceResource(actor, "visits")
          ? { agentId: effectiveAgentFilter }
          : {}),
      }
    : null;

  const txWhere = canViewTransactions
    ? {
        ...buildScopeWhere(actor, "transactions", "view"),
        status: "pending", // strictly active/pending only; NEVER completed/cancelled
        ...(effectiveAgentFilter && canFilterWorkspaceResource(actor, "transactions")
          ? { agentId: effectiveAgentFilter }
          : {}),
      }
    : null;

  const fuWhere = canViewFollowups
    ? {
        ...buildScopeWhere(actor, "followups", "view"),
        status: "pending",
        ...(effectiveAgentFilter && canFilterWorkspaceResource(actor, "followups")
          ? { assigneeId: effectiveAgentFilter }
          : {}),
      }
    : null;

  const interactionWhere = canViewCustomers
    ? {
        ...buildScopeWhere(actor, "customerInteractions", "view"),
        createdAt: { gte: periodStart },
      }
    : null;

  const ql = INTELLIGENCE_CONFIG.queryLimits;

  // STRICT SELECT ALLOWLISTS:
  // - NEVER select PropertyVisit.privateNotes or PropertyVisitItem.privateNotes
  // - NEVER select PropertyTransaction.commissionAmount, .notes, or party.notes
  // - NEVER select PropertyRelationship.notes or customer details on relationships
  const [
    customersRaw,
    propertiesRaw,
    visitsRaw,
    pendingTxRaw,
    followupsRaw,
    interactionsRaw,
    activeRelRaw,
    agentsRaw,
  ] = await Promise.all([
    custWhere
      ? db.customer.findMany({
          where: custWhere,
          select: {
            id: true,
            name: true,
            phone: true,
            phoneNormalized: true,
            status: true,
            priority: true,
            agentId: true,
            lastContactAt: true,
            createdAt: true,
            roles: { select: { id: true, role: true, source: true } },
            extraPhones: { select: { id: true, phone: true, phoneNormalized: true } },
            requirements: {
              select: {
                id: true,
                title: true,
                isPrimary: true,
                dealType: true,
                propertyType: true,
                budgetMax: true,
                depositMax: true,
                monthlyRentMax: true,
                locations: true,
                minArea: true,
                minBedrooms: true,
                mustHave: true,
              },
              orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
            },
          },
          orderBy: [{ lastContactAt: "desc" }, { createdAt: "desc" }],
          take: ql.customers,
        })
      : [],
    propWhere
      ? db.property.findMany({
          where: propWhere,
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
            area: true,
            bedrooms: true,
            parking: true,
            hasElevator: true,
            hasStorage: true,
            price: true,
            deposit: true,
            monthlyRent: true,
            amenities: true,
            inquiriesCount: true,
            viewsCount: true,
            agentId: true,
            createdAt: true,
            updatedAt: true,
            _count: { select: { images: true } },
          },
          orderBy: { createdAt: "asc" },
          take: ql.properties,
        })
      : [],
    visitWhere
      ? db.propertyVisit.findMany({
          where: visitWhere,
          select: {
            id: true,
            customerId: true,
            agentId: true,
            visitedAt: true,
            status: true,
            customer: canViewCustomers
              ? { select: { id: true, name: true, agentId: true } }
              : false,
            items: {
              select: {
                id: true,
                propertyId: true,
                interestLevel: true,
                decision: true,
                property: canViewProperties
                  ? { select: { id: true, code: true, title: true, district: true, status: true } }
                  : false,
              },
            },
          },
          orderBy: { visitedAt: "desc" },
          take: ql.visits,
        })
      : [],
    txWhere
      ? db.propertyTransaction.findMany({
          where: txWhere,
          select: {
            id: true,
            propertyId: true,
            agentId: true,
            dealType: true,
            status: true,
            transactionDate: true,
            createdAt: true,
            property: canViewProperties
              ? { select: { id: true, code: true, title: true, district: true } }
              : false,
          },
          orderBy: { transactionDate: "asc" },
          take: ql.transactions,
        })
      : [],
    fuWhere
      ? db.followUp.findMany({
          where: fuWhere,
          select: {
            id: true,
            title: true,
            customerId: true,
            propertyId: true,
            visitItemId: true,
            assigneeId: true,
            priority: true,
            status: true,
            dueDate: true,
            dueTime: true,
            customer: canViewCustomers ? { select: { id: true, name: true } } : false,
            property: canViewProperties ? { select: { id: true, code: true, title: true } } : false,
          },
          orderBy: [{ dueDate: "asc" }, { dueTime: "asc" }],
          take: ql.followups,
        })
      : [],
    interactionWhere
      ? db.customerInteraction.findMany({
          where: interactionWhere,
          select: {
            id: true,
            customerId: true,
            propertyId: true,
            actorId: true,
            type: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: ql.interactions,
        })
      : [],
    canViewProperties && canViewOwners
      ? db.propertyRelationship.findMany({
          where: {
            workspaceId: actor.workspaceId,
            endedAt: null,
            property: propWhere,
          },
          select: {
            propertyId: true,
            relationshipType: true,
          },
          take: ql.relationships,
        })
      : [],
    canFilterAgents
      ? db.workspaceMember.findMany({
          where: { workspaceId: actor.workspaceId, status: "active" },
          select: {
            id: true,
            role: true,
            user: { select: { name: true } },
          },
          orderBy: { role: "asc" },
        })
      : [],
  ]);

  // Normalize properties (flatten _count.images -> imageCount)
  const properties = propertiesRaw.map((p) => ({
    ...p,
    imageCount: p._count?.images ?? 0,
  }));
  const activeProperties = properties.filter((p) => p.status === "active");

  // Guard visit/followup customer & property display strictly to scoped IDs
  const allowedCustomerIds = new Set(customersRaw.map((c) => c.id));
  const allowedPropertyIds = new Set(properties.map((p) => p.id));

  const visits = visitsRaw.map((v) => ({
    ...v,
    customer: v.customer && allowedCustomerIds.has(v.customer.id) ? v.customer : null,
    items: (v.items || []).map((it) => ({
      ...it,
      property: it.property && allowedPropertyIds.has(it.property.id) ? it.property : null,
    })),
  }));

  const followups = followupsRaw.map((f) => ({
    ...f,
    customer: f.customer && allowedCustomerIds.has(f.customer.id) ? f.customer : null,
    property: f.property && allowedPropertyIds.has(f.property.id) ? f.property : null,
  }));

  // Group records by customer / property for O(N) lookups (zero N+1)
  const visitsByCustomer = new Map();
  const recentActivityByProperty = new Map();
  for (const v of visits) {
    if (!visitsByCustomer.has(v.customerId)) visitsByCustomer.set(v.customerId, []);
    visitsByCustomer.get(v.customerId).push(v);
    if (v.status !== "cancelled" && v.status !== "no_show" && new Date(v.visitedAt) >= periodStart) {
      for (const it of v.items || []) {
        recentActivityByProperty.set(
          it.propertyId,
          (recentActivityByProperty.get(it.propertyId) || 0) + 1,
        );
      }
    }
  }

  const interactionsByCustomer = new Map();
  for (const inter of interactionsRaw) {
    if (!interactionsByCustomer.has(inter.customerId)) interactionsByCustomer.set(inter.customerId, []);
    interactionsByCustomer.get(inter.customerId).push(inter);
    if (inter.propertyId) {
      recentActivityByProperty.set(
        inter.propertyId,
        (recentActivityByProperty.get(inter.propertyId) || 0) + 1,
      );
    }
  }

  const followupsByCustomer = new Map();
  for (const f of followups) {
    if (!followupsByCustomer.has(f.customerId)) followupsByCustomer.set(f.customerId, []);
    followupsByCustomer.get(f.customerId).push(f);
  }

  // Cross-resource matching ONLY when BOTH customers.view AND properties.view are granted
  const matchPairs = [];
  const bestMatchByCustomer = new Map();
  const matchCountByProperty = canCrossMatch ? new Map() : null;
  const strongMatchCustomerIds = new Set();

  if (canCrossMatch) {
    for (const c of customersRaw) {
      if (c.status === "closed") continue;
      const reqs = Array.isArray(c.requirements) ? c.requirements : [];
      if (reqs.length === 0) continue;

      for (const prop of activeProperties) {
        let bestForPair = null;
        for (const req of reqs) {
          const ev = evaluateIntelligenceMatch(prop, req);
          if (ev.insufficientData) continue;
          if (!bestForPair || ev.score > bestForPair.score) {
            bestForPair = { ...ev, requirementId: req.id, requirementTitle: req.title || "" };
          }
        }
        if (!bestForPair || bestForPair.score < INTELLIGENCE_CONFIG.matchThresholds.minimumForSuggestion) {
          continue;
        }

        const prevBest = bestMatchByCustomer.get(c.id);
        if (prevBest === undefined || bestForPair.score > prevBest) {
          bestMatchByCustomer.set(c.id, bestForPair.score);
        }

        if (bestForPair.score >= INTELLIGENCE_CONFIG.matchThresholds.strong) {
          strongMatchCustomerIds.add(c.id);
          matchCountByProperty.set(prop.id, (matchCountByProperty.get(prop.id) || 0) + 1);
        }

        matchPairs.push({
          id: `match:${c.id}:${prop.id}`,
          customerId: c.id,
          customerName: c.name,
          customerAgentId: c.agentId || null,
          propertyId: prop.id,
          propertyCode: prop.code,
          propertyTitle: prop.title,
          propertyDistrict: prop.district,
          propertyDealType: prop.dealType,
          propertyAgentId: prop.agentId || null,
          requirementId: bestForPair.requirementId,
          requirementTitle: bestForPair.requirementTitle,
          score: bestForPair.score,
          level: bestForPair.level,
          levelMeta: bestForPair.levelMeta,
          specifiedCount: bestForPair.specifiedCount,
          matchedCriteria: bestForPair.matchedCriteria,
          conflictingCriteria: bestForPair.conflictingCriteria,
          missingCriteria: bestForPair.missingCriteria,
          unspecifiedCriteria: bestForPair.unspecifiedCriteria,
          customerHref: `/customers/${c.id}`,
          propertyHref: `/properties/${prop.id}`,
        });
      }
    }
    matchPairs.sort((a, b) => b.score - a.score);
  }

  // Module A: Priority Customers
  const allPriorityCustomers = canViewCustomers
    ? customersRaw
        .filter((c) => c.status !== "closed")
        .map((c) =>
          evaluatePriorityCustomer(c, {
            visits: visitsByCustomer.get(c.id) || [],
            interactions: interactionsByCustomer.get(c.id) || [],
            followups: followupsByCustomer.get(c.id) || [],
            bestMatchScore: bestMatchByCustomer.has(c.id) ? bestMatchByCustomer.get(c.id) : null,
            periodDays: safeDays,
            now,
            todayDateKey,
          }),
        )
        .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
    : [];

  // Module C: Follow-up Intelligence
  const allFollowupAlerts =
    canViewFollowups || canViewCustomers
      ? evaluateFollowUpAlerts({
          followups: canViewFollowups ? followups : [],
          customers: canViewCustomers ? customersRaw : [],
          visits: canViewVisits ? visits : [],
          strongMatchCustomerIds,
          now,
          todayDateKey,
        })
      : [];

  // Module D: Stale Property Listings
  const allStaleProperties = canViewProperties
    ? evaluateStaleProperties({
        properties: activeProperties,
        recentActivityByPropertyId: recentActivityByProperty,
        matchCountByPropertyId: matchCountByProperty,
        periodDays: safeDays,
        now,
      })
    : [];

  // Module E: Sales Opportunity Pipeline
  const allSalesOpportunities = evaluateSalesOpportunities({
    visits,
    followups,
    interactions: interactionsRaw,
    matchPairs,
    properties: activeProperties,
    transactions: pendingTxRaw,
    canViewVisits,
    canViewFollowups,
    canViewTransactions,
    canCrossMatch,
    now,
  });

  // Module F: Data Quality Warnings
  const activeRelPropIds =
    canViewProperties && canViewOwners
      ? new Set(activeRelRaw.map((r) => r.propertyId))
      : null;

  const allDataQualityWarnings = evaluateDataQualityWarnings({
    customers: customersRaw,
    properties,
    activeRelationshipPropertyIds: activeRelPropIds,
    canViewCustomers,
    canViewProperties,
    canViewOwners,
  });

  // Optional priority & agent filtering (only affects returned view; already strictly scoped!)
  const priorityCustomers = applyPriorityFilter(
    allPriorityCustomers,
    priority,
    "category",
  ).slice(0, safeLimit);

  const matchingOpportunities = matchPairs.slice(0, safeLimit);
  const followupAlerts = applyPriorityFilter(allFollowupAlerts, priority, "severity").slice(
    0,
    safeLimit,
  );
  const staleProperties = applyPriorityFilter(allStaleProperties, priority, "severity").slice(
    0,
    safeLimit,
  );
  const salesOpportunities = applyPriorityFilter(
    filterByAgent(allSalesOpportunities, effectiveAgentFilter),
    priority,
    "severity",
  ).slice(0, safeLimit);
  const dataQualityWarnings = applyPriorityFilter(
    allDataQualityWarnings,
    priority,
    "severity",
  ).slice(0, safeLimit);

  return {
    meta: {
      generatedAt: now.toISOString(),
      periodDays: safeDays,
      appliedAgentFilter: effectiveAgentFilter,
      canFilterAgents,
      capabilities: {
        customers: canViewCustomers,
        properties: canViewProperties,
        owners: canViewOwners,
        visits: canViewVisits,
        transactions: canViewTransactions,
        followups: canViewFollowups,
        matching: canCrossMatch,
      },
      thresholds: INTELLIGENCE_CONFIG.thresholds,
      priorityThresholds: INTELLIGENCE_CONFIG.priorityThresholds,
    },
    overview: {
      priorityCustomersHigh: canViewCustomers
        ? allPriorityCustomers.filter((c) => c.category === "critical" || c.category === "high").length
        : null,
      matchingOpportunities: canCrossMatch ? matchPairs.length : null,
      overdueFollowups: canViewFollowups
        ? allFollowupAlerts.filter((a) => a.alertType === "overdue").length
        : null,
      followupAlertsTotal: canViewFollowups || canViewCustomers ? allFollowupAlerts.length : null,
      staleProperties: canViewProperties ? allStaleProperties.length : null,
      salesOpportunities: allSalesOpportunities.length,
      dataQualityWarnings: allDataQualityWarnings.length,
    },
    priorityCustomers,
    matchingOpportunities,
    followupAlerts,
    staleProperties,
    salesOpportunities,
    dataQualityWarnings,
    agents: agentsRaw.map((m) => ({
      id: m.id,
      name: m.user?.name || "مشاور",
      role: m.role,
    })),
  };
}
