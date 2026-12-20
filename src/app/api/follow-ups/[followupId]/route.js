import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { deleteFollowUp, updateFollowUp } from "@/lib/services/followup-service";

const UpdateFollowUpSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  type: z.enum(["call", "visit", "message", "meeting"]).optional(),
  priority: z.enum(["high", "medium", "low"]).optional(),
  status: z.enum(["pending", "done"]).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "تاریخ سررسید معتبر نیست.").optional(),
  dueTime: z.string().regex(/^\d{2}:\d{2}$/, "ساعت سررسید معتبر نیست.").optional(),
  note: z.string().trim().max(2000).optional(),
  propertyId: z.string().trim().nullable().optional(),
  visitItemId: z.string().trim().nullable().optional(),
  assigneeId: z.string().trim().min(1).optional(),
});

export async function PATCH(request, { params }) {
  const { followupId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "followups.edit");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = UpdateFollowUpSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات پیگیری نامعتبر است.", parsed.error.flatten());
  }

  const result = await updateFollowUp({ actor: check.actor, followupId, input: parsed.data });
  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "FOLLOWUP_UPDATE_FAILED", result.error);
  }

  return NextResponse.json({ followup: result.followup });
}

export async function DELETE(_request, { params }) {
  const { followupId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "followups.delete");
  if (!check.ok) return check.response;

  const result = await deleteFollowUp({ actor: check.actor, followupId });
  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "FOLLOWUP_DELETE_FAILED", result.error);
  }

  return NextResponse.json(result);
}
