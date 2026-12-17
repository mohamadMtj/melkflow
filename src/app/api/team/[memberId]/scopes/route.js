import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { updateMemberScopes } from "@/lib/services/workspace-service";

const UpdateScopesSchema = z.object({
  scopes: z
    .array(
      z.object({
        resource: z.string(),
        viewScope: z.enum(["own", "workspace"]),
        manageScope: z.enum(["own", "workspace"]).nullable().optional(),
      }),
    )
    .min(1),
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

  const parsed = UpdateScopesSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات محدوده داده نامعتبر است.", parsed.error.flatten());
  }

  const result = await updateMemberScopes({
    actor: check.actor,
    targetMemberId: memberId,
    scopes: parsed.data.scopes,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, "SCOPE_UPDATE_FAILED", result.error);
  }

  return NextResponse.json(result);
}
