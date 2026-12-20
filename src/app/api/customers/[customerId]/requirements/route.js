import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { createCustomerRequirement } from "@/lib/services/customer-service";

const RequirementSchema = z.object({
  title: z.string().trim().max(120).optional().default(""),
  isPrimary: z.boolean().optional(),
  dealType: z.enum(["sale", "rent"]),
  propertyType: z.enum(["apartment", "villa", "land", "office", "shop"]),
  budgetMax: z.coerce.number().min(0).nullable().optional(),
  depositMax: z.coerce.number().min(0).nullable().optional(),
  monthlyRentMax: z.coerce.number().min(0).nullable().optional(),
  locations: z.array(z.string().trim().min(1).max(80)).max(20).optional().default([]),
  minArea: z.coerce.number().int().min(0).max(100000).optional().default(0),
  minBedrooms: z.coerce.number().int().min(0).max(50).optional().default(0),
  mustHave: z.array(z.string().trim().min(1).max(80)).max(30).optional().default([]),
  note: z.string().trim().max(2000).optional().default(""),
});

export async function POST(request, { params }) {
  const { customerId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.edit");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = RequirementSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات نیازمندی نامعتبر است.", parsed.error.flatten());
  }

  const result = await createCustomerRequirement({
    actor: check.actor,
    customerId,
    input: parsed.data,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "REQUIREMENT_CREATE_FAILED", result.error);
  }

  return NextResponse.json({ requirement: result.requirement }, { status: 201 });
}
