import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import {
  createCustomerInteraction,
  listCustomerInteractions,
} from "@/lib/services/interaction-service";

const CreateInteractionSchema = z.object({
  type: z.enum(["call", "visit", "message", "meeting", "proposal", "note"]).default("note"),
  title: z.string().trim().min(2, "عنوان تعامل الزامی است.").max(180),
  note: z.string().trim().max(3000).optional().default(""),
  propertyId: z.string().trim().min(1).nullable().optional(),
});

export async function GET(_request, { params }) {
  const { customerId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.view");
  if (!check.ok) return check.response;

  const result = await listCustomerInteractions({ actor: check.actor, customerId });
  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "NOT_FOUND", result.error);
  }

  return NextResponse.json({ items: result.items });
}

export async function POST(request, { params }) {
  const { customerId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.interactions.create");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = CreateInteractionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات تعامل نامعتبر است.", parsed.error.flatten());
  }

  const result = await createCustomerInteraction({
    actor: check.actor,
    customerId,
    input: parsed.data,
  });

  if (!result.ok) {
    return jsonError(
      result.status || 400,
      result.code || "INTERACTION_CREATE_FAILED",
      result.error,
    );
  }

  return NextResponse.json({ interaction: result.interaction }, { status: 201 });
}
