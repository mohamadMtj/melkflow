import { NextResponse } from "next/server";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { revokeWorkspaceInvite } from "@/lib/services/workspace-service";

export async function POST(_request, { params }) {
  const { memberId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "team.invite");
  if (!check.ok) return check.response;

  const result = await revokeWorkspaceInvite({
    actor: check.actor,
    targetMemberId: memberId,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, "REVOKE_FAILED", result.error);
  }

  return NextResponse.json({ ok: true });
}
