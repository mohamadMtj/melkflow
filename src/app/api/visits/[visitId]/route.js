import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { cancelVisit, getVisitById, updateVisit } from "@/lib/services/visit-service";

const UpdateVisitItemSchema = z.object({
  propertyId: z.string().trim().min(1),
  interestLevel: z.enum(["none", "low", "medium", "high"]).optional(),
  decision: z.enum(["liked", "considering", "rejected"]).optional(),
  feedback: z.string().trim().max(2000).optional(),
  privateNotes: z.string().trim().max(2000).optional(),
  nextStep: z.string().trim().max(500).optional(),
  sortOrder: z.coerce.number().int().min(0).max(100).optional(),
});

const UpdateVisitSchema = z.object({
  agentId: z.string().trim().min(1).optional(),
  visitedAt: z.string().datetime().optional(),
  status: z.enum(["scheduled", "completed", "cancelled", "no_show"]).optional(),
  overallFeedback: z.string().trim().max(3000).optional(),
  privateNotes: z.string().trim().max(3000).optional(),
  cancellationReason: z.string().trim().max(500).optional(),
  items: z.array(UpdateVisitItemSchema).max(20).optional(),
});

export async function GET(_request, { params }) {
  const { visitId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "visits.view");
  if (!check.ok) return check.response;

  const result = await getVisitById({ actor: check.actor, visitId });
  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "NOT_FOUND", result.error);
  }

  return NextResponse.json({ visit: result.visit });
}

export async function PATCH(request, { params }) {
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

  const parsed = UpdateVisitSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات بازدید نامعتبر است.", parsed.error.flatten());
  }

  const result = await updateVisit({
    actor: check.actor,
    visitId,
    input: parsed.data,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "VISIT_UPDATE_FAILED", result.error);
  }

  return NextResponse.json({ visit: result.visit });
}

export async function DELETE(_request, { params }) {
  const { visitId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "visits.delete");
  if (!check.ok) return check.response;

  const result = await cancelVisit({ actor: check.actor, visitId });
  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "VISIT_CANCEL_FAILED", result.error);
  }

  return NextResponse.json({ visit: result.visit });
}
