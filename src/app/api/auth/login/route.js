import { NextResponse } from "next/server";
import { z } from "zod";
import { getActorAuthorizationSummary, jsonError } from "@/lib/auth/authorize";
import { normalizeEmail, verifyPassword } from "@/lib/auth/crypto";
import { enforceLoginRateLimit } from "@/lib/auth/rate-limit";
import { createSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

const LoginSchema = z.object({
  email: z.string().trim().min(3, "ایمیل یا شناسه کاربری الزامی است."),
  password: z.string().min(1, "رمز عبور الزامی است."),
});

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات ورود نامعتبر است.", parsed.error.flatten());
  }

  const email = normalizeEmail(parsed.data.email);
  const rateCheck = await enforceLoginRateLimit({
    request,
    email,
  });
  if (!rateCheck.ok) return rateCheck.response;

  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      memberships: {
        where: { status: "active" },
        orderBy: { joinedAt: "asc" },
        include: {
          workspace: true,
          permissions: { select: { permission: true } },
          dataScopes: { select: { resource: true, viewScope: true, manageScope: true } },
        },
      },
    },
  });

  if (!user || !user.isActive) {
    return jsonError(401, "INVALID_CREDENTIALS", "ایمیل یا رمز عبور نادرست است.");
  }

  const passwordValid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!passwordValid) {
    return jsonError(401, "INVALID_CREDENTIALS", "ایمیل یا رمز عبور نادرست است.");
  }

  const activeMember = user.memberships[0] || null;
  await createSession({
    userId: user.id,
    activeWorkspaceId: activeMember?.workspaceId || null,
  });

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  if (activeMember) {
    await prisma.workspaceMember.update({
      where: { id: activeMember.id },
      data: { lastActiveAt: new Date() },
    });
  }

  return NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
    },
    workspace: activeMember?.workspace || null,
    authorization: activeMember ? getActorAuthorizationSummary(activeMember) : null,
  });
}
