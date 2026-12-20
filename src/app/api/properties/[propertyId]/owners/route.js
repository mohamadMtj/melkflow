import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import {
  createPropertyRelationship,
  listPropertyRelationships,
} from "@/lib/services/property-relationship-service";

const CreateRelationshipSchema = z.object({
  customerId: z.string().trim().min(1, "انتخاب شخص الزامی است."),
  relationshipType: z.enum(["legal_owner", "seller", "landlord", "representative", "agency_listing"]),
  sharePercent: z.coerce.number().int().min(1).max(100).nullable().optional(),
  isPrimary: z.boolean().optional().default(false),
  notes: z.string().trim().max(1000).optional().default(""),
  startedAt: z.string().datetime().optional(),
});

export async function GET(request, { params }) {
  const { propertyId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "properties.owners.view");
  if (!check.ok) return check.response;

  const { searchParams } = new URL(request.url);
  const includeEnded = searchParams.get("includeEnded") !== "false";

  const result = await listPropertyRelationships({
    actor: check.actor,
    propertyId,
    includeEnded,
  });

  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "NOT_FOUND", result.error);
  }

  return NextResponse.json({ items: result.items });
}

export async function POST(request, { params }) {
  const { propertyId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "properties.owners.manage");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = CreateRelationshipSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات ارتباط مالکیت نامعتبر است.", parsed.error.flatten());
  }

  const result = await createPropertyRelationship({
    actor: check.actor,
    propertyId,
    input: parsed.data,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "RELATIONSHIP_CREATE_FAILED", result.error);
  }

  return NextResponse.json({ relationship: result.relationship }, { status: 201 });
}
