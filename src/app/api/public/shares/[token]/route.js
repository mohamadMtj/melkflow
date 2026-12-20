import { NextResponse } from "next/server";
import { jsonError } from "@/lib/auth/authorize";
import { getClientIp } from "@/lib/auth/rate-limit";
import { resolvePublicPropertyShare } from "@/lib/services/share-service";

export async function GET(request, { params }) {
  const { token } = await params;
  const ip = getClientIp(request);
  const ua = request.headers.get("user-agent") || "";
  const referrer = request.headers.get("referer") || null;

  const result = await resolvePublicPropertyShare({
    rawToken: token,
    viewerIdentifier: `${ip}:${ua.slice(0, 80)}`,
    referrer,
    recordView: true,
  });

  if (!result.ok) {
    return jsonError(result.status || 404, result.code || "NOT_FOUND", result.error);
  }

  return NextResponse.json(result.data, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
