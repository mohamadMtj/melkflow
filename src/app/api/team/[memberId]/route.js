import { NextResponse } from "next/server";
import { z } from "zod";
import { hasPermission, jsonError, requireActiveMember } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

const UpdateMemberSchema = z.object({
  role: z.enum(["owner", "manager", "agent"]).optional(),
  title: z.string().trim().min(1).optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

export async function PATCH(request, { params }) {
  const { memberId } = await params;
  const context = await getAuthContext();
  const check = requireActiveMember(context);
  if (!check.ok) return check.response;

  const { actor } = check;
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = UpdateMemberSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات ارسالی نامعتبر است.", parsed.error.flatten());
  }

  const target = await prisma.workspaceMember.findFirst({
    where: { id: memberId, workspaceId: actor.workspaceId },
  });
  if (!target) {
    return jsonError(404, "NOT_FOUND", "عضو مورد نظر در این فضای کاری یافت نشد.");
  }

  if (target.role === "owner") {
    return jsonError(403, "OWNER_PROTECTED", "نقش یا وضعیت مالک قابل تغییر نیست.");
  }

  if (parsed.data.role === "owner") {
    return jsonError(403, "FORBIDDEN", "ارتقا به مالک فقط از طریق انتقال مالکیت مجاز است.");
  }

  if (parsed.data.role !== undefined || parsed.data.title !== undefined) {
    if (actor.role !== "owner" && !hasPermission(actor, "team.edit")) {
      return jsonError(403, "FORBIDDEN", "مجوز ویرایش عضو تیم را ندارید.");
    }
    if (parsed.data.role !== undefined && actor.role !== "owner" && actor.id === target.id) {
      return jsonError(403, "FORBIDDEN", "امکان تغییر نقش خودتان وجود ندارد.");
    }
  }

  if (parsed.data.status !== undefined) {
    if (actor.role !== "owner" && !hasPermission(actor, "team.suspend")) {
      return jsonError(403, "FORBIDDEN", "مجوز تعلیق یا فعال‌سازی عضو را ندارید.");
    }
    if (actor.id === target.id) {
      return jsonError(403, "FORBIDDEN", "امکان تعلیق حساب خودتان وجود ندارد.");
    }
    if (target.status === "invited" || !target.userId) {
      return jsonError(409, "INVALID_STATE", "عضو دعوت‌شده تا پیش از پذیرش دعوت قابل فعال‌سازی نیست.");
    }
  }

  const updated = await prisma.workspaceMember.update({
    where: { id: target.id },
    data: {
      ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
    },
    select: {
      id: true,
      role: true,
      status: true,
      title: true,
      permissionPreset: true,
    },
  });

  return NextResponse.json({ member: updated });
}
