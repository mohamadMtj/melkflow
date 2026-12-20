import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { getCustomerById, getCustomerProfile, updateCustomer } from "@/lib/services/customer-service";

const UpdateRequirementSchema = z.object({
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

const UpdateCustomerSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  phone: z.string().trim().min(7).max(30).optional(),
  email: z.string().trim().email("ایمیل معتبر نیست.").or(z.literal("")).nullable().optional(),
  status: z.enum(["active", "negotiating", "lead", "closed"]).optional(),
  priority: z.enum(["high", "medium", "low"]).optional(),
  source: z.string().trim().min(1).max(80).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
  notes: z.string().trim().max(4000).optional(),
  agentId: z.string().trim().min(1).optional(),
  roles: z.array(z.enum(["buyer", "seller", "tenant"])).max(3).optional(),
  confirmedRoles: z.array(z.enum(["buyer", "seller", "tenant"])).max(3).optional(),
  requirements: UpdateRequirementSchema.optional(),
});

export async function GET(request, { params }) {
  const { customerId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.view");
  if (!check.ok) return check.response;

  const { searchParams } = new URL(request.url);
  if (searchParams.get("includeProfile") === "true") {
    const profileResult = await getCustomerProfile({ actor: check.actor, customerId });
    if (!profileResult.ok) {
      return jsonError(profileResult.status || 404, profileResult.code || "NOT_FOUND", profileResult.error);
    }
    return NextResponse.json({
      customer: profileResult.profile.customer,
      profile: profileResult.profile,
    });
  }

  const result = await getCustomerById({ actor: check.actor, customerId });
  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "NOT_FOUND", result.error);
  }

  return NextResponse.json({ customer: result.customer });
}

export async function PATCH(request, { params }) {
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

  const parsed = UpdateCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات ارسالی نامعتبر است.", parsed.error.flatten());
  }

  const result = await updateCustomer({ actor: check.actor, customerId, input: parsed.data });
  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "CUSTOMER_UPDATE_FAILED", result.error);
  }

  return NextResponse.json({ customer: result.customer });
}
