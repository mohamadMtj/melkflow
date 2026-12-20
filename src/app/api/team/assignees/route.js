import { NextResponse } from "next/server";
import { hasPermission, requireActiveMember } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export async function GET() {
  const context = await getAuthContext();
  const check = requireActiveMember(context);
  if (!check.ok) return check.response;

  const { actor } = check;
  const canQueryAssignees =
    actor.role === "owner" ||
    hasPermission(actor, "properties.create") ||
    hasPermission(actor, "properties.edit") ||
    hasPermission(actor, "customers.create") ||
    hasPermission(actor, "customers.edit") ||
    hasPermission(actor, "followups.create") ||
    hasPermission(actor, "followups.edit") ||
    hasPermission(actor, "team.view");

  if (!canQueryAssignees) {
    return NextResponse.json({ assignees: [] });
  }

  // Minimal non-sensitive directory: never exposes emails, invites, or permissions.
  const members = await prisma.workspaceMember.findMany({
    where: {
      workspaceId: actor.workspaceId,
      status: "active",
    },
    orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
    select: {
      id: true,
      role: true,
      title: true,
      user: { select: { name: true } },
    },
  });

  return NextResponse.json({
    assignees: members.map((member) => ({
      id: member.id,
      name: member.user?.name || "مشاور",
      role: member.role,
      title: member.title || null,
    })),
  });
}
