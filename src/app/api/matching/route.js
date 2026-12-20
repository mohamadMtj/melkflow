import { NextResponse } from "next/server";
import { buildScopeWhere, hasPermission, requireActiveMember } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { serializeCustomer, serializeProperty } from "@/lib/services/crm-helpers";

export async function GET(request) {
  const context = await getAuthContext();
  const check = requireActiveMember(context);
  if (!check.ok) return check.response;

  const { actor } = check;
  const canViewCustomers = hasPermission(actor, "customers.view");
  const canViewProperties = hasPermission(actor, "properties.view");

  if (!canViewCustomers || !canViewProperties) {
    return NextResponse.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "برای استفاده از تطبیق هوشمند به مجوز مشاهده مشتریان و فایل‌ها نیاز دارید.",
        },
      },
      { status: 403 },
    );
  }

  const { searchParams } = new URL(request.url);
  const activeOnly = searchParams.get("activeOnly") !== "false";

  const [customers, properties] = await Promise.all([
    prisma.customer.findMany({
      where: {
        ...buildScopeWhere(actor, "customers", "view"),
        archivedAt: null,
      },
      include: {
        requirements: true,
        interactions: {
          where: { type: "proposal", workspaceId: actor.workspaceId },
          select: { id: true, type: true, propertyId: true },
        },
      },
      orderBy: [{ priority: "asc" }, { lastContactAt: "desc" }],
      take: 100,
    }),
    prisma.property.findMany({
      where: {
        ...buildScopeWhere(actor, "properties", "view"),
        ...(activeOnly ? { status: "active" } : { status: { not: "archived" } }),
      },
      include: {
        images: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
  ]);

  return NextResponse.json({
    customers: customers.map(serializeCustomer),
    properties: properties.map(serializeProperty),
  });
}
