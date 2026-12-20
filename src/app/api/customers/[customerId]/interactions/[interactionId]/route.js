import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import {
  deleteCustomerInteraction,
  updateCustomerInteraction,
} from "@/lib/services/interaction-service";

const UpdateInteractionSchema = z.object({
  type: z.enum(["call", "visit", "message", "meeting", "proposal", "note"]).optional(),
  title: z.string().trim().min(2).max(180).optional(),
  note: z.string().trim().max(3000).optional(),
});

export async function PATCH(request, { params }) {
  const { customerId, interactionId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.interactions.edit");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = UpdateInteractionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات تعامل نامعتبر است.", parsed.error.flatten());
  }

  const result = await updateCustomerInteraction({
    actor: check.actor,
    customerId,
    interactionId,
    input: parsed.data,
  });

  if (!result.ok) {
    return jsonError(
      result.status || 404,
      result.code || "INTERACTION_UPDATE_FAILED",
      result.error,
    );
  }

  return NextResponse.json({ interaction: result.interaction });
}

export async function DELETE(_request, { params }) {
  const { customerId, interactionId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.interactions.delete");
  if (!check.ok) return check.response;

  const result = await deleteCustomerInteraction({
    actor: check.actor,
    customerId,
    interactionId,
  });

  if (!result.ok) {
    return jsonError(
      result.status || 404,
      result.code || "INTERACTION_DELETE_FAILED",
      result.error,
    );
  }

  return NextResponse.json(result);
}
