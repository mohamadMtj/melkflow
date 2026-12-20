import { NextResponse } from "next/server";
import { hasPermission, requireActiveMember } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";
import { getFollowUpSummary } from "@/lib/services/followup-service";

export async function GET() {
  const context = await getAuthContext();
  const check = requireActiveMember(context);
  if (!check.ok) return check.response;

  if (!hasPermission(check.actor, "followups.view")) {
    return NextResponse.json({ overdue: 0, today: 0, dueCount: 0, dueItems: [] });
  }

  const summary = await getFollowUpSummary({ actor: check.actor });
  return NextResponse.json(summary);
}
