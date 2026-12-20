import { NextResponse } from "next/server";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { parsePagination } from "@/lib/services/crm-helpers";
import { getCustomerTimeline } from "@/lib/services/customer-service";

export async function GET(request, { params }) {
  const { customerId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.view");
  if (!check.ok) return check.response;

  const { searchParams } = new URL(request.url);
  const { page, pageSize } = parsePagination(searchParams, { defaultSize: 50, maxSize: 100 });

  const result = await getCustomerTimeline({
    actor: check.actor,
    customerId,
    page,
    pageSize,
  });

  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "NOT_FOUND", result.error);
  }

  return NextResponse.json({ items: result.items, pagination: result.pagination });
}
