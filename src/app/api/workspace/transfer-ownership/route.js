import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireActiveMember } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { transferWorkspaceOwnership } from "@/lib/services/workspace-service";

const TransferSchema = z.object({
  targetMemberId: z.string().min(1, "شناسه عضو مقصد الزامی است."),
  currentPassword: z.string().min(1, "رمز عبور فعلی الزامی است."),
});

export async function POST(request) {
  const context = await getAuthContext();
  const check = requireActiveMember(context);
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = TransferSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات ارسالی نامعتبر است.", parsed.error.flatten());
  }

  const result = await transferWorkspaceOwnership({
    actor: check.actor,
    actorUserId: context.user.id,
    targetMemberId: parsed.data.targetMemberId,
    currentPassword: parsed.data.currentPassword,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, "TRANSFER_FAILED", result.error);
  }

  return NextResponse.json(result);
}
