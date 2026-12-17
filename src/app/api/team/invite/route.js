import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { enforceAuthRateLimit } from "@/lib/auth/rate-limit";
import { getAuthContext } from "@/lib/auth/session";
import { inviteWorkspaceMember } from "@/lib/services/workspace-service";

const InviteSchema = z.object({
  email: z.string().email("ایمیل معتبر نیست."),
  role: z.enum(["owner", "manager", "agent"]).optional().default("agent"),
  title: z.string().trim().optional(),
  preset: z.enum(["restricted", "standard", "full", "custom"]).optional(),
  permissions: z.array(z.string()).optional(),
  scopes: z
    .array(
      z.object({
        resource: z.string(),
        viewScope: z.enum(["own", "workspace"]),
        manageScope: z.enum(["own", "workspace"]).nullable().optional(),
      }),
    )
    .optional(),
});

export async function POST(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "team.invite");
  if (!check.ok) return check.response;

  const rateCheck = await enforceAuthRateLimit({
    request,
    scope: "team_invite",
    identifier: `${check.actor.workspaceId}:${check.actor.id}`,
  });
  if (!rateCheck.ok) return rateCheck.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = InviteSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات دعوت‌نامه نامعتبر است.", parsed.error.flatten());
  }

  const result = await inviteWorkspaceMember({
    actor: check.actor,
    ...parsed.data,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "INVITE_FAILED", result.error);
  }

  return NextResponse.json(
    {
      member: {
        id: result.member.id,
        invitedEmail: result.member.invitedEmail,
        role: result.member.role,
        status: result.member.status,
        permissionPreset: result.member.permissionPreset,
        inviteExpiresAt: result.inviteExpiresAt,
      },
      invitePath: `/accept-invite?token=${result.rawToken}`,
    },
    { status: 201 },
  );
}
