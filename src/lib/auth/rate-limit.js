import crypto from "node:crypto";
import { prisma } from "../db/prisma.js";
import { hashToken } from "./crypto.js";

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function isTrustedProxyEnabled(env = process.env) {
  const raw = String(env?.TRUSTED_PROXY ?? "").trim().toLowerCase();
  return raw === "true" || raw === "1";
}

export function getRateLimitConfig(scope) {
  const windowSeconds = parsePositiveInt(process.env.AUTH_RATE_LIMIT_WINDOW_SECONDS, 900);
  const limits = {
    login: parsePositiveInt(process.env.LOGIN_RATE_LIMIT_MAX, 10),
    login_ip: parsePositiveInt(process.env.LOGIN_IP_RATE_LIMIT_MAX, 30),
    forgot_password: parsePositiveInt(process.env.FORGOT_PASSWORD_RATE_LIMIT_MAX, 5),
    reset_password: parsePositiveInt(process.env.RESET_PASSWORD_RATE_LIMIT_MAX, 5),
    team_invite: parsePositiveInt(process.env.TEAM_INVITE_RATE_LIMIT_MAX, 20),
    team_resend: parsePositiveInt(process.env.TEAM_RESEND_RATE_LIMIT_MAX, 20),
    accept_invite: parsePositiveInt(process.env.ACCEPT_INVITE_RATE_LIMIT_MAX, 10),
  };
  return {
    windowMs: windowSeconds * 1000,
    max: limits[scope] || 10,
  };
}

export function getClientIp(request, { trustedProxy = isTrustedProxyEnabled() } = {}) {
  if (trustedProxy) {
    const realIp = request?.headers?.get?.("x-real-ip")?.trim();
    if (realIp) return realIp;

    const forwarded = request?.headers?.get?.("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) return first;
    }
  }

  return request?.ip || "direct";
}

export function buildRateLimitKey({ scope, ip, identifier }) {
  return hashToken(`${scope}:${ip}:${String(identifier || "anonymous")}`);
}

export async function cleanupExpiredRateLimitBuckets({
  now = new Date(),
  batchSize = 100,
  store,
} = {}) {
  const safeBatch = Math.max(1, Math.min(500, Number(batchSize) || 100));
  try {
    if (store?.cleanup) {
      return await store.cleanup({ now, batchSize: safeBatch });
    }
    const deleted = await prisma.$executeRaw`
      DELETE FROM "RateLimitBucket"
      WHERE "id" IN (
        SELECT "id"
        FROM "RateLimitBucket"
        WHERE "resetAt" < ${now}
        ORDER BY "resetAt" ASC
        LIMIT ${safeBatch}
      )
    `;
    return Number(deleted || 0);
  } catch {
    // Cleanup failures must never disable or break rate limiting.
    return 0;
  }
}

export async function consumeRateLimit({
  scope,
  ip,
  identifier,
  windowMs,
  max,
  now = new Date(),
  store,
  cleanupProbability = 0.05,
}) {
  const config = getRateLimitConfig(scope);
  const effectiveWindowMs = windowMs ?? config.windowMs;
  const effectiveMax = max ?? config.max;
  const key = buildRateLimitKey({ scope, ip, identifier });
  const nextReset = new Date(now.getTime() + effectiveWindowMs);

  let row;
  if (store?.consume) {
    row = await store.consume({ key, now, nextReset });
  } else {
    const id = crypto.randomUUID();
    const rows = await prisma.$queryRaw`
      INSERT INTO "RateLimitBucket" ("id", "key", "count", "resetAt", "updatedAt")
      VALUES (${id}, ${key}, 1, ${nextReset}, ${now})
      ON CONFLICT ("key") DO UPDATE
      SET
        "count" = CASE
          WHEN "RateLimitBucket"."resetAt" <= ${now} THEN 1
          ELSE "RateLimitBucket"."count" + 1
        END,
        "resetAt" = CASE
          WHEN "RateLimitBucket"."resetAt" <= ${now} THEN ${nextReset}
          ELSE "RateLimitBucket"."resetAt"
        END,
        "updatedAt" = ${now}
      RETURNING "count", "resetAt"
    `;
    row = rows[0];
  }

  if (cleanupProbability > 0 && Math.random() < cleanupProbability) {
    await cleanupExpiredRateLimitBuckets({ now, store });
  }

  const count = Number(row?.count ?? 1);
  const resetAt = row?.resetAt ? new Date(row.resetAt) : nextReset;
  const allowed = count <= effectiveMax;
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAt.getTime() - now.getTime()) / 1000));

  return {
    allowed,
    count,
    remaining: Math.max(0, effectiveMax - count),
    resetAt,
    retryAfterSeconds,
  };
}

function buildRateLimitedResponse(retryAfterSeconds) {
  return Response.json(
    {
      error: {
        code: "RATE_LIMITED",
        message: "تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.",
      },
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
      },
    },
  );
}

export async function enforceAuthRateLimit({ request, scope, identifier, store }) {
  const ip = getClientIp(request);
  const result = await consumeRateLimit({ scope, ip, identifier, store });
  if (result.allowed) {
    return { ok: true, ...result };
  }

  return {
    ok: false,
    response: buildRateLimitedResponse(result.retryAfterSeconds),
  };
}

export async function enforceLoginRateLimit({ request, email, store }) {
  const ip = getClientIp(request);
  const [ipBucket, accountBucket] = await Promise.all([
    consumeRateLimit({ scope: "login_ip", ip, identifier: "ip", store }),
    consumeRateLimit({ scope: "login", ip, identifier: email, store }),
  ]);

  if (ipBucket.allowed && accountBucket.allowed) {
    return { ok: true, ipBucket, accountBucket };
  }

  const retryAfter = Math.max(
    ipBucket.allowed ? 0 : ipBucket.retryAfterSeconds,
    accountBucket.allowed ? 0 : accountBucket.retryAfterSeconds,
  );

  return {
    ok: false,
    response: buildRateLimitedResponse(Math.max(1, retryAfter)),
  };
}
