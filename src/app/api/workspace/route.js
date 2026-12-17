import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { createWorkspaceWithOwner } from "@/lib/services/workspace-service";

const CreateWorkspaceSchema = z.object({
  name: z.string().trim().min(2, "نام فضای کاری الزامی است."),
  city: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  address: z.string().trim().optional(),
});

const UpdateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).optional(),
  city: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  defaultPropertyStatus: z
    .enum(["active", "reserved", "sold", "rented", "draft", "archived"])
    .optional(),
  pushFollowUpReminders: z.boolean().optional(),
  showDashboardFollowUps: z.boolean().optional(),
});

export async function GET() {
  const context = await getAuthContext();
  const check = requirePermission(context, "workspace.view");
  if (!check.ok) return check.response;

  return NextResponse.json({ workspace: context.workspace });
}

export async function POST(request) {
  const context = await getAuthContext();
  if (!context?.user) {
    return jsonError(401, "UNAUTHORIZED", "لطفاً وارد حساب کاربری شوید.");
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = CreateWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات فضای کاری نامعتبر است.", parsed.error.flatten());
  }

  const { workspace, ownerMember } = await createWorkspaceWithOwner({
    ownerUserId: context.user.id,
    ...parsed.data,
  });

  await prisma.session.update({
    where: { id: context.session.id },
    data: { activeWorkspaceId: workspace.id },
  });

  return NextResponse.json({ workspace, member: ownerMember }, { status: 201 });
}

export async function PATCH(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "workspace.edit");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = UpdateWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات ارسالی نامعتبر است.", parsed.error.flatten());
  }

  const updated = await prisma.workspace.update({
    where: { id: check.actor.workspaceId },
    data: parsed.data,
  });

  await prisma.activityLog.create({
    data: {
      workspaceId: check.actor.workspaceId,
      actorId: check.actor.id,
      type: "workspace",
      title: "تنظیمات فضای کاری به‌روزرسانی شد",
      description: "اطلاعات یا ترجیحات فضای کاری ویرایش شد.",
      targetType: "workspace",
      targetId: updated.id,
    },
  });

  return NextResponse.json({ workspace: updated });
}
