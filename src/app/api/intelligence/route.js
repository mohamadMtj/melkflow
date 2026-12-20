import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireActiveMember } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { INTELLIGENCE_CONFIG } from "@/lib/intelligence/constants";
import { getIntelligenceDashboard } from "@/lib/services/intelligence-service";

const QuerySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((v) => INTELLIGENCE_CONFIG.allowedPeriodDays.includes(v), {
      message: "بازه زمانی انتخاب‌شده معتبر نیست.",
    })
    .optional()
    .default(INTELLIGENCE_CONFIG.defaultPeriodDays),
  priority: z
    .enum(["all", "critical", "high", "medium", "low"])
    .optional()
    .default("all"),
  agentId: z.string().trim().min(1).max(80).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(INTELLIGENCE_CONFIG.maxLimit)
    .optional()
    .default(INTELLIGENCE_CONFIG.defaultLimit),
});

export async function GET(request) {
  const context = await getAuthContext();
  const check = requireActiveMember(context);
  if (!check.ok) return check.response;

  const { searchParams } = new URL(request.url);
  const parsed = QuerySchema.safeParse({
    days: searchParams.get("days") || undefined,
    priority: searchParams.get("priority") || undefined,
    agentId: searchParams.get("agentId") || undefined,
    limit: searchParams.get("limit") || undefined,
  });

  if (!parsed.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "پارامترهای فیلتر نامعتبر است.",
      parsed.error.flatten(),
    );
  }

  try {
    const data = await getIntelligenceDashboard({
      actor: check.actor,
      periodDays: parsed.data.days,
      priority: parsed.data.priority,
      agentId: parsed.data.agentId || null,
      limit: parsed.data.limit,
    });
    return NextResponse.json(data);
  } catch (error) {
    console.error("Intelligence endpoint failed:", error?.code || error?.message || "unknown");
    return jsonError(
      500,
      "INTELLIGENCE_FAILED",
      "دریافت تحلیل‌های هوشمند در حال حاضر ممکن نیست.",
    );
  }
}
