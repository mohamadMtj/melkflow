import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/auth/authorize";
import { hashPassword, hashToken } from "@/lib/auth/crypto";
import { enforceAuthRateLimit } from "@/lib/auth/rate-limit";
import { prisma } from "@/lib/db/prisma";

const ResetPasswordSchema = z.object({
  token: z.string().min(16, "توکن بازیابی نامعتبر است."),
  password: z.string().min(8, "رمز عبور باید حداقل ۸ کاراکتر باشد."),
});

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = ResetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات ارسالی نامعتبر است.", parsed.error.flatten());
  }

  const tokenHash = hashToken(parsed.data.token);
  const rateCheck = await enforceAuthRateLimit({
    request,
    scope: "reset_password",
    identifier: tokenHash,
  });
  if (!rateCheck.ok) return rateCheck.response;

  const now = new Date();
  const newPasswordHash = await hashPassword(parsed.data.password);

  const result = await prisma.$transaction(async (tx) => {
    const record = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });

    if (!record || record.usedAt || record.expiresAt <= now) {
      return { ok: false };
    }

    const updated = await tx.passwordResetToken.updateMany({
      where: {
        id: record.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (updated.count !== 1) {
      return { ok: false };
    }

    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash: newPasswordHash },
    });

    await tx.session.deleteMany({
      where: { userId: record.userId },
    });

    return { ok: true };
  });

  if (!result.ok) {
    return jsonError(400, "INVALID_OR_EXPIRED_TOKEN", "توکن بازیابی نامعتبر یا منقضی شده است.");
  }

  return NextResponse.json({ ok: true });
}
