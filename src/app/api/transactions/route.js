import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { parsePagination } from "@/lib/services/crm-helpers";
import { createTransaction, listTransactions } from "@/lib/services/transaction-service";

const PartySchema = z.object({
  customerId: z.string().trim().min(1, "شناسه شخص الزامی است."),
  role: z.enum(["buyer", "seller", "landlord", "tenant", "representative"]),
  isPrimary: z.boolean().optional().default(false),
  sharePercent: z.coerce.number().int().min(1).max(100).nullable().optional(),
  notes: z.string().trim().max(500).optional().default(""),
});

const CreateTransactionSchema = z.object({
  propertyId: z.string().trim().min(1, "انتخاب ملک الزامی است."),
  agentId: z.string().trim().min(1).optional(),
  dealType: z.enum(["sale", "rent"]),
  status: z.enum(["pending", "completed", "cancelled"]).optional().default("pending"),
  transactionDate: z.string().datetime().optional(),
  finalPrice: z.coerce.number().min(0).nullable().optional(),
  finalDeposit: z.coerce.number().min(0).nullable().optional(),
  finalMonthlyRent: z.coerce.number().min(0).nullable().optional(),
  commissionAmount: z.coerce.number().min(0).nullable().optional(),
  contractRef: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(3000).optional().default(""),
  parties: z.array(PartySchema).min(1, "حداقل یک طرف معامله الزامی است.").max(20),
});

export async function GET(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "transactions.view");
  if (!check.ok) return check.response;

  const { searchParams } = new URL(request.url);
  const { page, pageSize } = parsePagination(searchParams, { defaultSize: 20, maxSize: 100 });
  const status = searchParams.get("status") || "";
  const dealType = searchParams.get("dealType") || "";

  const result = await listTransactions({
    actor: check.actor,
    page,
    pageSize,
    filters: {
      propertyId: searchParams.get("propertyId") || undefined,
      customerId: searchParams.get("customerId") || undefined,
      status: ["pending", "completed", "cancelled"].includes(status) ? status : undefined,
      dealType: ["sale", "rent"].includes(dealType) ? dealType : undefined,
    },
  });

  return NextResponse.json(result);
}

export async function POST(request) {
  const context = await getAuthContext();
  const check = requirePermission(context, "transactions.create");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = CreateTransactionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات معامله نامعتبر است.", parsed.error.flatten());
  }

  const result = await createTransaction({
    actor: check.actor,
    input: parsed.data,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "TRANSACTION_CREATE_FAILED", result.error);
  }

  return NextResponse.json({ transaction: result.transaction }, { status: 201 });
}
