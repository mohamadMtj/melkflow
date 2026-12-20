import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import {
  endPropertyRelationship,
  updatePropertyRelationship,
} from "@/lib/services/property-relationship-service";

const UpdateRelationshipSchema = z.object({
  relationshipType: z
    .enum(["legal_owner", "seller", "landlord", "representative", "agency_listing"])
    .optional(),
  sharePercent: z.coerce.number().int().min(1).max(100).nullable().optional(),
  isPrimary: z.boolean().optional(),
  notes: z.string().trim().max(1000).optional(),
});

export async function PATCH(request, { params }) {
  const { propertyId, ownerId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "properties.owners.manage");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = UpdateRelationshipSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات ارتباط مالکیت نامعتبر است.", parsed.error.flatten());
  }

  const result = await updatePropertyRelationship({
    actor: check.actor,
    propertyId,
    relationshipId: ownerId,
    input: parsed.data,
  });

  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "RELATIONSHIP_UPDATE_FAILED", result.error);
  }

  return NextResponse.json({ relationship: result.relationship });
}

export async function DELETE(_request, { params }) {
  const { propertyId, ownerId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "properties.owners.manage");
  if (!check.ok) return check.response;

  const result = await endPropertyRelationship({
    actor: check.actor,
    propertyId,
    relationshipId: ownerId,
  });

  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "RELATIONSHIP_END_FAILED", result.error);
  }

  return NextResponse.json(result);
}
