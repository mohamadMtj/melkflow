import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { getPropertyById, updateProperty } from "@/lib/services/property-service";

const UpdatePropertySchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().max(4000).optional(),
  dealType: z.enum(["sale", "rent"]).optional(),
  propertyType: z.enum(["apartment", "villa", "land", "office", "shop"]).optional(),
  status: z.enum(["active", "reserved", "sold", "rented", "draft", "archived"]).optional(),
  city: z.string().trim().min(1).max(80).optional(),
  district: z.string().trim().min(1).max(100).optional(),
  address: z.string().trim().max(300).optional(),
  area: z.coerce.number().int().min(1).max(1000000).optional(),
  landArea: z.coerce.number().int().min(1).max(1000000).nullable().optional(),
  bedrooms: z.coerce.number().int().min(0).max(50).optional(),
  bathrooms: z.coerce.number().int().min(0).max(50).optional(),
  yearBuilt: z.coerce.number().int().min(1300).max(2200).nullable().optional(),
  floor: z.coerce.number().int().min(-5).max(200).nullable().optional(),
  totalFloors: z.coerce.number().int().min(1).max(200).nullable().optional(),
  parking: z.coerce.number().int().min(0).max(50).optional(),
  hasElevator: z.boolean().optional(),
  hasStorage: z.boolean().optional(),
  price: z.coerce.number().min(0).nullable().optional(),
  deposit: z.coerce.number().min(0).nullable().optional(),
  monthlyRent: z.coerce.number().min(0).nullable().optional(),
  amenities: z.array(z.string().trim().min(1).max(80)).max(40).optional(),
  images: z
    .array(
      z.union([
        z.string().trim().min(1).max(500),
        z.object({
          url: z.string().trim().min(1).max(500),
          caption: z.string().trim().max(160).nullable().optional(),
        }),
      ]),
    )
    .max(12)
    .optional(),
  agentId: z.string().trim().min(1).optional(),
});

export async function GET(_request, { params }) {
  const { propertyId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "properties.view");
  if (!check.ok) return check.response;

  const result = await getPropertyById({ actor: check.actor, propertyId });
  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "NOT_FOUND", result.error);
  }

  return NextResponse.json({ property: result.property });
}

export async function PATCH(request, { params }) {
  const { propertyId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "properties.edit");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = UpdatePropertySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات ارسالی نامعتبر است.", parsed.error.flatten());
  }

  const result = await updateProperty({ actor: check.actor, propertyId, input: parsed.data });
  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "PROPERTY_UPDATE_FAILED", result.error);
  }

  return NextResponse.json({ property: result.property });
}
