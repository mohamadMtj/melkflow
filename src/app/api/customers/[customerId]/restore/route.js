import { NextResponse } from "next/server";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { restoreCustomer } from "@/lib/services/customer-service";

export async function POST(_request, { params }) {
  const { customerId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.delete");
  if (!check.ok) return check.response;

  const result = await restoreCustomer({ actor: check.actor, customerId });
  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "CUSTOMER_RESTORE_FAILED", result.error);
  }

  return NextResponse.json({ customer: result.customer });
}
