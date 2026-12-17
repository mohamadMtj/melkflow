import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { updateMemberPermissions } from "@/lib/services/workspace-service";

const UpdatePermissionsSchema = z.object({
  preset: z.enum(["restricted", "standard", "full", "custom"]).optional(),
  permissions: z.array(z.string()).optional(),
});

export async function PATCH(request, { params }) {
  const { memberId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "team.permissions.manage");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = UpdatePermissionsSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات دسترسی‌ها نامعتبر است.", parsed.error.flatten());
  }

  const result = await updateMemberPermissions({
    actor: check.actor,
    targetMemberId: memberId,
    preset: parsed.data.preset,
    permissions: parsed.data.permissions,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, "PERMISSION_UPDATE_FAILED", result.error);
  }

  return NextResponse.json(result);
}
