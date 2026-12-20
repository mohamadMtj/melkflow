import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { parsePagination } from "@/lib/services/crm-helpers";
import { createVisit, listVisits } from "@/lib/services/visit-service";

const VisitItemSchema = z.object({
  propertyId: z.string().trim().min(1, "شناسه ملک الزامی است."),
  interestLevel: z.enum(["none", "low", "medium", "high"]).optional().default("none"),
  decision: z.enum(["liked", "considering", "rejected"]).optional().default("considering"),
  feedback: z.string().trim().max(2000).optional().default(""),
  privateNotes: z.string().trim().max(2000).optional().default(""),
  nextStep: z.string().trim().max(500).optional().default(""),
  sortOrder: z.coerce.number().int().min(0).max(100).optional(),
});

const CreateVisitSchema = z.object({
  customerId: z.string().trim().min(1, "انتخاب شخص الزامی است."),
  agentId: z.string().trim().min(1).optional(),
  visitedAt: z.string().datetime().optional(),
  status: z.enum(["scheduled", "completed", "cancelled", "no_show"]).optional().default("scheduled"),
  overallFeedback: z.string().trim().max(3000).optional().default(""),
  privateNotes: z.string().trim().max(3000).optional().default(""),
  requestKey: z.string().trim().min(8).max(120).optional(),
  items: z.array(VisitItemSchema).min(1, "حداقل یک ملک باید انتخاب شود.").max(20),
});

export async function GET(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "visits.view");
  if (!check.ok) return check.response;

  const { searchParams } = new URL(request.url);
  const { page, pageSize } = parsePagination(searchParams, { defaultSize: 20, maxSize: 100 });
  const status = searchParams.get("status") || "";

  const result = await listVisits({
    actor: check.actor,
    page,
    pageSize,
    filters: {
      customerId: searchParams.get("customerId") || undefined,
      propertyId: searchParams.get("propertyId") || undefined,
      status: ["scheduled", "completed", "cancelled", "no_show"].includes(status) ? status : undefined,
    },
  });

  return NextResponse.json(result);
}

export async function POST(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "visits.create");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = CreateVisitSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات بازدید نامعتبر است.", parsed.error.flatten());
  }

  const result = await createVisit({
    actor: check.actor,
    input: parsed.data,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "VISIT_CREATE_FAILED", result.error);
  }

  return NextResponse.json(
    { visit: result.visit, deduplicated: Boolean(result.deduplicated) },
    { status: result.deduplicated ? 200 : 201 },
  );
}
