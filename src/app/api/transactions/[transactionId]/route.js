import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import {
  cancelTransaction,
  getTransactionById,
  updateTransaction,
} from "@/lib/services/transaction-service";

const UpdateTransactionSchema = z.object({
  dealType: z.enum(["sale", "rent"]).optional(),
  status: z.enum(["pending", "completed", "cancelled"]).optional(),
  transactionDate: z.string().datetime().optional(),
  finalPrice: z.coerce.number().min(0).nullable().optional(),
  finalDeposit: z.coerce.number().min(0).nullable().optional(),
  finalMonthlyRent: z.coerce.number().min(0).nullable().optional(),
  commissionAmount: z.coerce.number().min(0).nullable().optional(),
  contractRef: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(3000).optional(),
});

export async function GET(_request, { params }) {
  const { transactionId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "transactions.view");
  if (!check.ok) return check.response;

  const result = await getTransactionById({ actor: check.actor, transactionId });
  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "NOT_FOUND", result.error);
  }

  return NextResponse.json({ transaction: result.transaction });
}

export async function PATCH(request, { params }) {
  const { transactionId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "transactions.edit");
  if (!check.ok) return check.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = UpdateTransactionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات معامله نامعتبر است.", parsed.error.flatten());
  }

  const result = await updateTransaction({
    actor: check.actor,
    transactionId,
    input: parsed.data,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "TRANSACTION_UPDATE_FAILED", result.error);
  }

  return NextResponse.json({ transaction: result.transaction });
}

export async function DELETE(_request, { params }) {
  const { transactionId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "transactions.cancel");
  if (!check.ok) return check.response;

  const result = await cancelTransaction({ actor: check.actor, transactionId });
  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "TRANSACTION_CANCEL_FAILED", result.error);
  }

  return NextResponse.json({ transaction: result.transaction });
}
