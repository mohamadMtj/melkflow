import { NextResponse } from "next/server";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { findDuplicatePhones } from "@/lib/services/customer-service";

export async function GET(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.view");
  if (!check.ok) return check.response;

  const { searchParams } = new URL(request.url);
  const phone = searchParams.get("phone") || "";
  const excludeCustomerId = searchParams.get("excludeCustomerId") || null;

  if (!phone.trim()) {
    return jsonError(400, "VALIDATION_ERROR", "شماره تماس الزامی است.");
  }

  const result = await findDuplicatePhones({
    actor: check.actor,
    phone,
    excludeCustomerId,
  });

  return NextResponse.json(result);
}
