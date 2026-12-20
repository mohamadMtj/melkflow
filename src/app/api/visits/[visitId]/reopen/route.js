import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { reopenVisit } from "@/lib/services/visit-service";

const ReopenVisitSchema = z.object({
  reason: z.string().trim().min(5, "ثبت دلیل حداقل ۵ کاراکتری الزامی است.").max(1000),
});

export async function POST(request, { params }) {
  const { visitId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "visits.edit");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = ReopenVisitSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات بازگشایی بازدید نامعتبر است.", parsed.error.flatten());
  }

  const result = await reopenVisit({
    actor: check.actor,
    visitId,
    reason: parsed.data.reason,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "VISIT_REOPEN_FAILED", result.error);
  }

  return NextResponse.json({ visit: result.visit });
}
