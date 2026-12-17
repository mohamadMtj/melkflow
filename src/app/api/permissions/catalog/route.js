import { NextResponse } from "next/server";
import { jsonError, requireActiveMember } from "@/lib/auth/authorize";
import {
  DATA_SCOPE_RESOURCES,
  DATA_SCOPES,
  PERMISSION_GROUPS,
  PRESET_DEFINITIONS,
  hasPermission,
} from "@/lib/auth/permissions";
import { getAuthContext } from "@/lib/auth/session";

export async function GET() {
  const context = await getAuthContext();
  const check = requireActiveMember(context);
  if (!check.ok) return check.response;

  const { actor } = check;
  if (
    actor.role !== "owner" &&
    !hasPermission(actor, "team.view") &&
    !hasPermission(actor, "team.permissions.manage")
  ) {
    return jsonError(403, "FORBIDDEN", "شما مجوز مشاهده کاتالوگ دسترسی‌ها را ندارید.");
  }

  return NextResponse.json({
    groups: PERMISSION_GROUPS,
    resources: DATA_SCOPE_RESOURCES,
    scopes: DATA_SCOPES,
    presets: PRESET_DEFINITIONS,
  });
}
