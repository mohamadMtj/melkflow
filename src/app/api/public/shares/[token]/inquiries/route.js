import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/auth/authorize";
import { getClientIp } from "@/lib/auth/rate-limit";
import { submitPublicInquiry } from "@/lib/services/share-service";

const PublicInquirySchema = z.object({
  name: z.string().trim().min(2, "نام و نام خانوادگی الزامی است.").max(120),
  phone: z
    .string()
    .trim()
    .min(7, "شماره تماس معتبر نیست.")
    .max(25)
    .regex(/^[0-9+\-\s()]+$/, "شماره تماس معتبر نیست."),
  note: z.string().trim().max(1000).optional().default(""),
});

export async function POST(request, { params }) {
  const { token } = await params;
  const ip = getClientIp(request);

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
  }

  const parsed = PublicInquirySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "اطلاعات درخواست بازدید نامعتبر است.",
      parsed.error.flatten(),
    );
  }

  const result = await submitPublicInquiry({
    rawToken: token,
    name: parsed.data.name,
    phone: parsed.data.phone,
    note: parsed.data.note,
    ip,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "INQUIRY_FAILED", result.error);
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
