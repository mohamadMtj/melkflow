import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { reverseTransaction } from "@/lib/services/transaction-service";

const ReverseTransactionSchema = z.object({
  reason: z.string().trim().min(5, "ثبت دلیل حداقل ۵ کاراکتری الزامی است.").max(1000),
  revertPropertyStatus: z.boolean().optional().default(true),
});

export async function POST(request, { params }) {
  const { transactionId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "transactions.reverse");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = ReverseTransactionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات برگشت معامله نامعتبر است.", parsed.error.flatten());
  }

  const result = await reverseTransaction({
    actor: check.actor,
    transactionId,
    reason: parsed.data.reason,
    revertPropertyStatus: parsed.data.revertPropertyStatus,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "TRANSACTION_REVERSE_FAILED", result.error);
  }

  return NextResponse.json({ transaction: result.transaction });
}
