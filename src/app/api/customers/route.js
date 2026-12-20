import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { parsePagination } from "@/lib/services/crm-helpers";
import { createCustomer, findDuplicatePhones, listCustomers } from "@/lib/services/customer-service";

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

const ExtraPhoneSchema = z.object({
  phone: z.string().trim().min(7, "شماره تماس معتبر نیست.").max(30),
  label: z.string().trim().max(60).optional().default(""),
  notes: z.string().trim().max(300).optional().default(""),
});

const CreateCustomerSchema = z.object({
  name: z.string().trim().min(2, "نام مشتری الزامی است.").max(140),
  phone: z.string().trim().min(7, "شماره تماس معتبر نیست.").max(30),
  email: z.string().trim().email("ایمیل معتبر نیست.").or(z.literal("")).nullable().optional(),
  status: z.enum(["active", "negotiating", "lead", "closed"]).optional().default("active"),
  priority: z.enum(["high", "medium", "low"]).optional().default("medium"),
  source: z.string().trim().min(1).max(80).optional().default("ثبت دستی"),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).optional().default([]),
  notes: z.string().trim().max(4000).optional().default(""),
  agentId: z.string().trim().min(1).optional(),
  roles: z.array(z.enum(["buyer", "seller", "tenant"])).max(3).optional(),
  extraPhones: z.array(ExtraPhoneSchema).max(10).optional(),
  requirements: RequirementSchema.optional(),
  requirementsList: z.array(RequirementSchema).max(10).optional(),
});

export async function GET(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.view");
  if (!check.ok) return check.response;

  const { searchParams } = new URL(request.url);
  const { page, pageSize } = parsePagination(searchParams, { defaultSize: 20, maxSize: 100 });

  const status = searchParams.get("status") || "";
  const priority = searchParams.get("priority") || "";
  const dealType = searchParams.get("dealType") || "";
  const role = searchParams.get("role") || "";

  const result = await listCustomers({
    actor: check.actor,
    page,
    pageSize,
    filters: {
      q: searchParams.get("q") || "",
      status: ["active", "negotiating", "lead", "closed"].includes(status) ? status : undefined,
      priority: ["high", "medium", "low"].includes(priority) ? priority : undefined,
      dealType: ["sale", "rent"].includes(dealType) ? dealType : undefined,
      role: ["buyer", "seller", "tenant"].includes(role) ? role : undefined,
      includeArchived: searchParams.get("includeArchived") === "true",
      archivedOnly: searchParams.get("archivedOnly") === "true",
    },
  });

  return NextResponse.json(result);
}

export async function POST(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "customers.create");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = CreateCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات مشتری نامعتبر است.", parsed.error.flatten());
  }

  const result = await createCustomer({ actor: check.actor, input: parsed.data });
  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "CUSTOMER_CREATE_FAILED", result.error);
  }

  const dupCheck = await findDuplicatePhones({
    actor: check.actor,
    phone: parsed.data.phone,
    excludeCustomerId: result.customer.id,
  });

  return NextResponse.json(
    {
      customer: result.customer,
      duplicateWarning: dupCheck.matches || [],
    },
    { status: 201 },
  );
}
