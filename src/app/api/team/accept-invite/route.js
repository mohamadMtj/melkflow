import { NextResponse } from "next/server";
import { z } from "zod";
import { getActorAuthorizationSummary, jsonError } from "@/lib/auth/authorize";
import { hashToken } from "@/lib/auth/crypto";
import { enforceAuthRateLimit } from "@/lib/auth/rate-limit";
import { createSession, getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { acceptWorkspaceInvite } from "@/lib/services/workspace-service";

const AcceptInviteSchema = z.object({
  token: z.string().min(16, "توکن دعوت‌نامه نامعتبر است."),
  name: z.string().trim().min(2).optional(),
  password: z.string().min(8, "رمز عبور باید حداقل ۸ کاراکتر باشد.").optional(),
  phone: z.string().trim().optional(),
});

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = AcceptInviteSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات پذیرش دعوت نامعتبر است.", parsed.error.flatten());
  }

  const rateCheck = await enforceAuthRateLimit({
    request,
    scope: "accept_invite",
    identifier: hashToken(parsed.data.token),
  });
  if (!rateCheck.ok) return rateCheck.response;

  const context = await getAuthContext();
  const result = await acceptWorkspaceInvite({
    rawToken: parsed.data.token,
    authenticatedUser: context?.user || null,
    name: parsed.data.name,
    password: parsed.data.password,
    phone: parsed.data.phone,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "INVITE_ACCEPT_FAILED", result.error);
  }

  if (result.isNewUser) {
    await createSession({
      userId: result.user.id,
      activeWorkspaceId: result.member.workspaceId,
    });
  } else if (context?.session) {
    await prisma.session.update({
      where: { id: context.session.id },
      data: { activeWorkspaceId: result.member.workspaceId },
    });
  }

  return NextResponse.json({
    workspace: result.member.workspace,
    authorization: getActorAuthorizationSummary(result.member),
  });
}
