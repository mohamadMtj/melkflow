import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { setCustomerRoles } from "@/lib/services/customer-service";

const SetRolesSchema = z.object({
  roles: z.array(z.enum(["buyer", "seller", "tenant"])).max(3),
  confirmedRoles: z.array(z.enum(["buyer", "seller", "tenant"])).max(3).optional().default([]),
});

export async function PATCH(request, { params }) {
  const { customerId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.edit");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = SetRolesSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "نقش‌های ارسالی نامعتبر است.", parsed.error.flatten());
  }

  const result = await setCustomerRoles({
    actor: check.actor,
    customerId,
    roles: parsed.data.roles,
    confirmedRoles: parsed.data.confirmedRoles,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "ROLE_UPDATE_FAILED", result.error);
  }

  return NextResponse.json({ roles: result.roles });
}
