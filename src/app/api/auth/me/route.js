import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getActorAuthorizationSummary,
  jsonError,
  requireActiveMember,
} from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

const SwitchWorkspaceSchema = z.object({
  workspaceId: z.string().min(1, "شناسه فضای کاری الزامی است."),
});

export async function GET() {
  const context = await getAuthContext();
  if (!context) {
    return jsonError(401, "UNAUTHORIZED", "نشست معتبر یافت نشد.");
  }

  const memberships = await prisma.workspaceMember.findMany({
    where: {
      userId: context.user.id,
      status: "active",
    },
    select: {
      id: true,
      workspaceId: true,
      role: true,
      workspace: {
        select: { id: true, name: true, city: true },
      },
    },
  });

  const activeCheck = requireActiveMember(context);

  return NextResponse.json({
    user: {
      id: context.user.id,
      name: context.user.name,
      email: context.user.email,
      phone: context.user.phone,
    },
    workspace: context.workspace,
    memberships,
    authorization: activeCheck.ok ? getActorAuthorizationSummary(activeCheck.actor) : null,
  });
}

export async function PATCH(request) {
  const context = await getAuthContext();
  if (!context) {
    return jsonError(401, "UNAUTHORIZED", "نشست معتبر یافت نشد.");
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = SwitchWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "شناسه فضای کاری نامعتبر است.");
  }

  const targetMembership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId: parsed.data.workspaceId,
        userId: context.user.id,
      },
    },
    include: {
      workspace: true,
      permissions: { select: { permission: true } },
      dataScopes: { select: { resource: true, viewScope: true, manageScope: true } },
    },
  });

  if (!targetMembership || targetMembership.status !== "active") {
    return jsonError(403, "FORBIDDEN", "دسترسی به این فضای کاری مجاز نیست.");
  }

  await prisma.session.update({
    where: { id: context.session.id },
    data: { activeWorkspaceId: targetMembership.workspaceId },
  });

  return NextResponse.json({
    workspace: targetMembership.workspace,
    authorization: getActorAuthorizationSummary(targetMembership),
  });
}
