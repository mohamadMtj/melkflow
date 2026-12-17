import { NextResponse } from "next/server";
import {
  buildScopeWhere,
  getEffectiveScope,
  hasPermission,
  resolveActorPermissions,
  resolveActorScopes,
} from "./permissions";

export function jsonError(status, code, message, details) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    },
    { status },
  );
}

export function serializeBigInt(value) {
  return JSON.parse(
    JSON.stringify(value, (_key, item) =>
      typeof item === "bigint" ? Number(item) : item,
    ),
  );
}

export function requireActiveMember(context) {
  if (!context?.user || !context?.session) {
    return { ok: false, response: jsonError(401, "UNAUTHORIZED", "لطفاً وارد حساب کاربری شوید.") };
  }
  if (!context.member || context.member.status !== "active") {
    return {
      ok: false,
      response: jsonError(403, "MEMBERSHIP_INACTIVE", "عضویت شما در این فضای کاری فعال نیست."),
    };
  }
  return { ok: true, actor: context.member };
}

export function requirePermission(context, permissionKey) {
  const memberCheck = requireActiveMember(context);
  if (!memberCheck.ok) return memberCheck;

  if (!hasPermission(memberCheck.actor, permissionKey)) {
    return {
      ok: false,
      response: jsonError(403, "FORBIDDEN", "شما مجوز انجام این عملیات را ندارید."),
    };
  }
  return memberCheck;
}

export function getActorAuthorizationSummary(actor) {
  return {
    memberId: actor.id,
    workspaceId: actor.workspaceId,
    role: actor.role,
    status: actor.status,
    permissionPreset: actor.permissionPreset,
    permissions: [...resolveActorPermissions(actor)],
    scopes: resolveActorScopes(actor),
  };
}

export { buildScopeWhere, getEffectiveScope, hasPermission };
