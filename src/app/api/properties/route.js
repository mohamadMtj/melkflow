import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { parsePagination } from "@/lib/services/crm-helpers";
import { createProperty, listProperties } from "@/lib/services/property-service";

const CreatePropertySchema = z.object({
  title: z.string().trim().min(2, "عنوان ملک الزامی است.").max(180),
  description: z.string().trim().max(4000).optional().default(""),
  dealType: z.enum(["sale", "rent"]),
  propertyType: z.enum(["apartment", "villa", "land", "office", "shop"]),
  status: z.enum(["active", "reserved", "sold", "rented", "draft", "archived"]).optional(),
  city: z.string().trim().min(1).max(80).optional().default("تهران"),
  district: z.string().trim().min(1, "محله یا منطقه الزامی است.").max(100),
  address: z.string().trim().max(300).optional().default(""),
  area: z.coerce.number().int().min(1, "متراژ معتبر الزامی است.").max(1000000),
  landArea: z.coerce.number().int().min(1).max(1000000).nullable().optional(),
  bedrooms: z.coerce.number().int().min(0).max(50).optional().default(0),
  bathrooms: z.coerce.number().int().min(0).max(50).optional().default(0),
  yearBuilt: z.coerce.number().int().min(1300).max(2200).nullable().optional(),
  floor: z.coerce.number().int().min(-5).max(200).nullable().optional(),
  totalFloors: z.coerce.number().int().min(1).max(200).nullable().optional(),
  parking: z.coerce.number().int().min(0).max(50).optional().default(0),
  hasElevator: z.boolean().optional().default(false),
  hasStorage: z.boolean().optional().default(false),
  price: z.coerce.number().min(0).nullable().optional(),
  deposit: z.coerce.number().min(0).nullable().optional(),
  monthlyRent: z.coerce.number().min(0).nullable().optional(),
  amenities: z.array(z.string().trim().min(1).max(80)).max(40).optional().default([]),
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
    .optional()
    .default([]),
  agentId: z.string().trim().min(1).optional(),
});

export async function GET(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "properties.view");
  if (!check.ok) return check.response;

  const { searchParams } = new URL(request.url);
  const { page, pageSize } = parsePagination(searchParams, { defaultSize: 20, maxSize: 100 });

  const dealType = searchParams.get("dealType") || "";
  const propertyType = searchParams.get("propertyType") || "";
  const status = searchParams.get("status") || "";
  const activeOnly = searchParams.get("activeOnly") === "true";

  const result = await listProperties({
    actor: check.actor,
    page,
    pageSize,
    filters: {
      q: searchParams.get("q") || "",
      dealType: ["sale", "rent"].includes(dealType) ? dealType : undefined,
      propertyType: ["apartment", "villa", "land", "office", "shop"].includes(propertyType)
        ? propertyType
        : undefined,
      status: ["active", "reserved", "sold", "rented", "draft", "archived"].includes(status)
        ? status
        : undefined,
      activeOnly,
      district: searchParams.get("district") || undefined,
      minArea: Number(searchParams.get("minArea")) || undefined,
      maxArea: Number(searchParams.get("maxArea")) || undefined,
      maxBudget: Number(searchParams.get("maxBudget")) || undefined,
      minBedrooms: Number(searchParams.get("minBedrooms")) || undefined,
      sort: searchParams.get("sort") || "newest",
    },
  });

  return NextResponse.json(result);
}

export async function POST(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "properties.create");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = CreatePropertySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات ملک نامعتبر است.", parsed.error.flatten());
  }

  const result = await createProperty({ actor: check.actor, input: parsed.data });
  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "PROPERTY_CREATE_FAILED", result.error);
  }

  return NextResponse.json({ property: result.property }, { status: 201 });
}
