import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { createPropertyShare, listPropertyShares } from "@/lib/services/share-service";

const CreateShareSchema = z.object({
  showAgentContact: z.boolean().optional().default(true),
  expiresInDays: z.coerce.number().int().min(1).max(365).nullable().optional().default(30),
});

export async function GET(_request, { params }) {
  const { propertyId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "properties.view");
  if (!check.ok) return check.response;

  const result = await listPropertyShares({ actor: check.actor, propertyId });
  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "NOT_FOUND", result.error);
  }

  return NextResponse.json({ shares: result.shares });
}

export async function POST(request, { params }) {
  const { propertyId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "sharing.create");
  if (!check.ok) return check.response;

  let body = {};
  const text = await request.text().catch(() => "");
  if (text.trim()) {
    try {
      body = JSON.parse(text);
    } catch {
      return jsonError(400, "INVALID_JSON", "بدنه درخواست نامعتبر است.");
    }
  }

  const parsed = CreateShareSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "تنظیمات لینک اشتراک‌گذاری نامعتبر است.", parsed.error.flatten());
  }

  const result = await createPropertyShare({
    actor: check.actor,
    propertyId,
    showAgentContact: parsed.data.showAgentContact,
    expiresInDays: parsed.data.expiresInDays,
  });

  if (!result.ok) {
    return jsonError(result.status || 400, result.code || "SHARE_CREATE_FAILED", result.error);
  }

  return NextResponse.json(
    {
      share: result.share,
      token: result.token,
      sharePath: result.sharePath,
    },
    { status: 201 },
  );
}
