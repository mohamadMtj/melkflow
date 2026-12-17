import { NextResponse } from "next/server";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { enforceAuthRateLimit } from "@/lib/auth/rate-limit";
import { getAuthContext } from "@/lib/auth/session";
import { resendWorkspaceInvite } from "@/lib/services/workspace-service";

export async function POST(request, { params }) {
  const { memberId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "team.invite");
  if (!check.ok) return check.response;

  const rateCheck = await enforceAuthRateLimit({
    request,
    scope: "team_resend",
    identifier: `${check.actor.workspaceId}:${check.actor.id}`,
  });
  if (!rateCheck.ok) return rateCheck.response;

  const result = await resendWorkspaceInvite({
    actor: check.actor,
    targetMemberId: memberId,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, "RESEND_FAILED", result.error);
  }

  return NextResponse.json({
    ok: true,
    inviteExpiresAt: result.inviteExpiresAt,
    invitePath: `/accept-invite?token=${result.rawToken}`,
  });
}
