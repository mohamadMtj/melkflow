import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/auth/authorize";
import { generateOpaqueToken, hashToken, normalizeEmail } from "@/lib/auth/crypto";
import { enforceAuthRateLimit } from "@/lib/auth/rate-limit";
import { prisma } from "@/lib/db/prisma";

const ForgotPasswordSchema = z.object({
  email: z.string().email("فرمت ایمیل معتبر نیست."),
});

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = ForgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "ایمیل واردشده معتبر نیست.");
  }

  const email = normalizeEmail(parsed.data.email);
  const rateCheck = await enforceAuthRateLimit({
    request,
    scope: "forgot_password",
    identifier: email,
  });
  if (!rateCheck.ok) return rateCheck.response;

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, isActive: true },
  });

  if (user && user.isActive) {
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await prisma.$transaction([
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      }),
    ]);
    // Email delivery integration will dispatch the reset link containing rawToken in Phase 3+.
  }

  return NextResponse.json({
    ok: true,
    message: "در صورت وجود حساب کاربری، دستورالعمل بازیابی ارسال می‌شود.",
  });
}
