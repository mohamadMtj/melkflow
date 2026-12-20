import { NextResponse } from "next/server";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { revokePropertyShare } from "@/lib/services/share-service";

export async function DELETE(_request, { params }) {
  const { propertyId, shareId } = await params;
  const context = await getAuthContext();
  const check = requirePermission(context, "sharing.revoke");
  if (!check.ok) return check.response;

  const result = await revokePropertyShare({ actor: check.actor, propertyId, shareId });
  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "SHARE_REVOKE_FAILED", result.error);
  }

  return NextResponse.json(result);
}
