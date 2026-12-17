import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/authorize";
import { resolveActorPermissions, resolveActorScopes } from "@/lib/auth/permissions";
import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export async function GET() {
  const context = await getAuthContext();
  const check = requirePermission(context, "team.view");
  if (!check.ok) return check.response;

  const members = await prisma.workspaceMember.findMany({
    where: { workspaceId: check.actor.workspaceId },
    orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
    include: {
      user: {
        select: { id: true, name: true, email: true, phone: true },
      },
      permissions: { select: { permission: true } },
      dataScopes: { select: { resource: true, viewScope: true, manageScope: true } },
    },
  });

  const now = new Date();
  return NextResponse.json({
    members: members.map((member) => {
      const isInvited = member.status === "invited";
      const isInviteRevoked = isInvited && Boolean(member.inviteRevokedAt);
      const isInviteExpired =
        isInvited &&
        !isInviteRevoked &&
        Boolean(member.inviteExpiresAt && member.inviteExpiresAt <= now);

      return {
        id: member.id,
        workspaceId: member.workspaceId,
        role: member.role,
        status: member.status,
        permissionPreset: member.permissionPreset,
        title: member.title,
        name: member.user?.name || member.invitedEmail || "دعوت‌شده",
        email: member.user?.email || member.invitedEmail,
        phone: member.user?.phone || null,
        invitedAt: member.invitedAt,
        inviteExpiresAt: isInvited ? member.inviteExpiresAt : null,
        inviteRevokedAt: isInvited ? member.inviteRevokedAt : null,
        isInviteRevoked,
        isInviteExpired,
        joinedAt: member.joinedAt,
        lastActiveAt: member.lastActiveAt,
        permissions:
          member.role === "owner"
            ? [...resolveActorPermissions({ ...member, status: "active" })]
            : member.permissions.map((item) => item.permission),
        scopes: resolveActorScopes({ ...member, status: "active" }),
      };
    }),
  });
}
