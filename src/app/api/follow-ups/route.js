import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { parsePagination } from "@/lib/services/crm-helpers";
import { createFollowUp, listFollowUps } from "@/lib/services/followup-service";

const CreateFollowUpSchema = z.object({
  title: z.string().trim().min(2, "عنوان پیگیری الزامی است.").max(180),
  customerId: z.string().trim().min(1, "انتخاب مشتری الزامی است."),
  propertyId: z.string().trim().min(1).nullable().optional(),
  visitItemId: z.string().trim().min(1).nullable().optional(),
  assigneeId: z.string().trim().min(1).optional(),
  type: z.enum(["call", "visit", "message", "meeting"]).optional().default("call"),
  priority: z.enum(["high", "medium", "low"]).optional().default("medium"),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "تاریخ سررسید معتبر نیست."),
  dueTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "ساعت سررسید معتبر نیست.")
    .optional()
    .default("10:00"),
  note: z.string().trim().max(2000).optional().default(""),
});

export async function GET(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "followups.view");
  if (!check.ok) return check.response;

  const { searchParams } = new URL(request.url);
  const { page, pageSize } = parsePagination(searchParams, { defaultSize: 50, maxSize: 100 });
  const bucket = searchParams.get("bucket") || "";
  const status = searchParams.get("status") || "";
  const priority = searchParams.get("priority") || "";

  const result = await listFollowUps({
    actor: check.actor,
    page,
    pageSize,
    filters: {
      bucket: ["overdue", "today", "upcoming", "done", "open"].includes(bucket)
        ? bucket
        : undefined,
      status: ["pending", "done"].includes(status) ? status : undefined,
      priority: ["high", "medium", "low"].includes(priority) ? priority : undefined,
      customerId: searchParams.get("customerId") || undefined,
      propertyId: searchParams.get("propertyId") || undefined,
      q: searchParams.get("q") || "",
    },
  });

  return NextResponse.json(result);
}

export async function POST(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "followups.create");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = CreateFollowUpSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات پیگیری نامعتبر است.", parsed.error.flatten());
  }

  const result = await createFollowUp({ actor: check.actor, input: parsed.data });
  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "FOLLOWUP_CREATE_FAILED", result.error);
  }

  return NextResponse.json({ followup: result.followup }, { status: 201 });
}
