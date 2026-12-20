import { NextResponse } from "next/server";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { deleteCustomerPhone } from "@/lib/services/customer-service";

export async function DELETE(_request, { params }) {
  const { customerId, phoneId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.edit");
  if (!check.ok) return check.response;

  const result = await deleteCustomerPhone({
    actor: check.actor,
    customerId,
    phoneId,
  });

  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "PHONE_DELETE_FAILED", result.error);
  }

  return NextResponse.json(result);
}
