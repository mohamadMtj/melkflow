import { NextResponse } from "next/server";
import {
  buildScopeWhere,
  getEffectiveScope,
  hasPermission,
  requireActiveMember,
} from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { getTopPropertyMatches } from "@/lib/matching";
import {
  serializeCustomer,
  serializeFollowUp,
  serializeProperty,
} from "@/lib/services/crm-helpers";

function getTodayDateKey(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function GET() {
  const context = await getAuthContext();
  const check = requireActiveMember(context);
  if (!check.ok) return check.response;

  const { actor } = check;
  const canViewProperties = hasPermission(actor, "properties.view");
  const canViewCustomers = hasPermission(actor, "customers.view");
  const canViewFollowups = hasPermission(actor, "followups.view");
  const canViewReports =
    actor.role === "owner" ||
    (hasPermission(actor, "reports.view") &&
      getEffectiveScope(actor, "reports")?.viewScope === "workspace");

  const propWhere = canViewProperties ? buildScopeWhere(actor, "properties", "view") : null;
  const custWhere = canViewCustomers
    ? { ...buildScopeWhere(actor, "customers", "view"), archivedAt: null }
    : null;
  const fuWhere = canViewFollowups ? buildScopeWhere(actor, "followups", "view") : null;
  const today = getTodayDateKey();

  const [
    totalProperties,
    activeProperties,
    recentPropertiesRaw,
    totalCustomers,
    activeCustomersRaw,
    overdueCount,
    todayCount,
    upcomingFollowupsRaw,
    urgentFollowupsRaw,
    activitiesRaw,
    matchingPropertiesRaw,
  ] = await Promise.all([
    propWhere ? prisma.property.count({ where: propWhere }) : 0,
    propWhere ? prisma.property.count({ where: { ...propWhere, status: "active" } }) : 0,
    propWhere
      ? prisma.property.findMany({
          where: propWhere,
          include: {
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
          },
          orderBy: { createdAt: "desc" },
          take: 3,
        })
      : [],
    custWhere ? prisma.customer.count({ where: custWhere }) : 0,
    custWhere
      ? prisma.customer.findMany({
          where: { ...custWhere, status: { not: "closed" } },
          include: { requirements: true },
          orderBy: { lastContactAt: "desc" },
          take: 50,
        })
      : [],
    fuWhere
      ? prisma.followUp.count({ where: { ...fuWhere, status: "pending", dueDate: { lt: today } } })
      : 0,
    fuWhere
      ? prisma.followUp.count({ where: { ...fuWhere, status: "pending", dueDate: today } })
      : 0,
    fuWhere
      ? prisma.followUp.findMany({
          where: { ...fuWhere, status: "pending", dueDate: { gt: today } },
          include: {
            customer: { select: { id: true, name: true, phone: true, status: true } },
            property: { select: { id: true, code: true, title: true, district: true } },
            assignee: {
              select: {
                id: true,
                title: true,
                role: true,
                status: true,
                user: { select: { name: true, phone: true } },
              },
            },
          },
          orderBy: [{ dueDate: "asc" }, { dueTime: "asc" }],
          take: 4,
        })
      : [],
    fuWhere
      ? prisma.followUp.findMany({
          where: { ...fuWhere, status: "pending", dueDate: { lte: today } },
          include: {
            customer: { select: { id: true, name: true, phone: true, status: true } },
            property: { select: { id: true, code: true, title: true, district: true } },
            assignee: {
              select: {
                id: true,
                title: true,
                role: true,
                status: true,
                user: { select: { name: true, phone: true } },
              },
            },
          },
          orderBy: [{ dueDate: "asc" }, { dueTime: "asc" }],
          take: 4,
        })
      : [],
    canViewReports
      ? prisma.activityLog.findMany({
          where: { workspaceId: actor.workspaceId },
          orderBy: { createdAt: "desc" },
          take: 8,
          include: {
            actor: {
              select: {
                id: true,
                user: { select: { name: true } },
              },
            },
          },
        })
      : prisma.activityLog.findMany({
          where: { workspaceId: actor.workspaceId, actorId: actor.id },
          orderBy: { createdAt: "desc" },
          take: 8,
          include: {
            actor: {
              select: {
                id: true,
                user: { select: { name: true } },
              },
            },
          },
        }),
    propWhere && custWhere
      ? prisma.property.findMany({
          where: { ...propWhere, status: "active" },
          include: { images: { orderBy: { sortOrder: "asc" } } },
          take: 100,
        })
      : [],
  ]);

  const serializedCustomers = activeCustomersRaw.map(serializeCustomer);
  const serializedMatchingProps = matchingPropertiesRaw.map(serializeProperty);

  const highMatchCount = serializedCustomers.reduce((count, customer) => {
    const top = getTopPropertyMatches(serializedMatchingProps, customer, {
      activeOnly: true,
      limit: 3,
    });
    return count + top.filter((entry) => entry.match.score >= 70).length;
  }, 0);

  const displayFollowups = (urgentFollowupsRaw.length ? urgentFollowupsRaw : upcomingFollowupsRaw).map(
    serializeFollowUp,
  );

  return NextResponse.json({
    stats: {
      totalProperties,
      activeProperties,
      totalCustomers,
      activeCustomers: serializedCustomers.length,
      overdueFollowups: overdueCount,
      todayFollowups: todayCount,
      dueFollowups: overdueCount + todayCount,
      highMatchCount,
    },
    recentProperties: recentPropertiesRaw.map(serializeProperty),
    displayFollowups,
    activities: activitiesRaw.map((item) => ({
      id: item.id,
      type: item.type,
      title: item.title,
      description: item.description,
      targetType: item.targetType,
      targetId: item.targetId,
      actorId: item.actorId,
      actorName: item.actor?.user?.name || "سیستم",
      at: item.createdAt.toISOString(),
    })),
  });
}
