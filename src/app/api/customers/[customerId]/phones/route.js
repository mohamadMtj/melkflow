import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { addCustomerPhone } from "@/lib/services/customer-service";

const AddPhoneSchema = z.object({
  phone: z.string().trim().min(7, "شماره تماس معتبر نیست.").max(30),
  label: z.string().trim().max(60).optional().default(""),
  notes: z.string().trim().max(300).optional().default(""),
});

export async function POST(request, { params }) {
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

  const parsed = AddPhoneSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "اطلاعات شماره تماس نامعتبر است.", parsed.error.flatten());
  }

  const result = await addCustomerPhone({
    actor: check.actor,
    customerId,
    input: parsed.data,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "PHONE_CREATE_FAILED", result.error);
  }

  return NextResponse.json(
    {
      phone: result.phone,
      duplicateWarning: result.duplicateWarning,
    },
    { status: 201 },
  );
}
