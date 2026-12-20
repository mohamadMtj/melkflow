import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import {
  deleteCustomerRequirement,
  updateCustomerRequirement,
} from "@/lib/services/customer-service";

const UpdateRequirementSchema = z.object({
  title: z.string().trim().max(120).optional(),
  isPrimary: z.boolean().optional(),
  dealType: z.enum(["sale", "rent"]).optional(),
  propertyType: z.enum(["apartment", "villa", "land", "office", "shop"]).optional(),
  budgetMax: z.coerce.number().min(0).nullable().optional(),
  depositMax: z.coerce.number().min(0).nullable().optional(),
  monthlyRentMax: z.coerce.number().min(0).nullable().optional(),
  locations: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  minArea: z.coerce.number().int().min(0).max(100000).optional(),
  minBedrooms: z.coerce.number().int().min(0).max(50).optional(),
  mustHave: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  note: z.string().trim().max(2000).optional(),
});

export async function PATCH(request, { params }) {
  const { customerId, requirementId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.edit");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = UpdateRequirementSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات نیازمندی نامعتبر است.", parsed.error.flatten());
  }

  const result = await updateCustomerRequirement({
    actor: check.actor,
    customerId,
    requirementId,
    input: parsed.data,
  });

  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "REQUIREMENT_UPDATE_FAILED", result.error);
  }

  return NextResponse.json({ requirement: result.requirement });
}

export async function DELETE(_request, { params }) {
  const { customerId, requirementId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.edit");
  if (!check.ok) return check.response;

  const result = await deleteCustomerRequirement({
    actor: check.actor,
    customerId,
    requirementId,
  });

  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "REQUIREMENT_DELETE_FAILED", result.error);
  }

  return NextResponse.json(result);
}
