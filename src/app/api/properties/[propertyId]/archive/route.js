import { NextResponse } from "next/server";
import { jsonError, requirePermission } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { archiveProperty } from "@/lib/services/property-service";

export async function POST(_request, { params }) {
  const { propertyId } = await params;
  const context = await getAuthContext();
  // Approved decision: Property archival requires `properties.edit`.
  const check = requirePermission(context, "properties.edit");
  if (!check.ok) return check.response;

  const result = await archiveProperty({ actor: check.actor, propertyId });
  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "PROPERTY_ARCHIVE_FAILED", result.error);
  }

  return NextResponse.json({
    property: result.property,
    alreadyArchived: Boolean(result.alreadyArchived),
  });
}
