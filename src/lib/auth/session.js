import { cookies } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { generateOpaqueToken, hashToken, isSessionExpired } from "./crypto";

export const SESSION_COOKIE_NAME = "mf_session";

export function getSessionTtlMs() {
  const days = Number.parseInt(process.env.SESSION_TTL_DAYS || "7", 10);
  const safeDays = Number.isFinite(days) && days > 0 ? days : 7;
  return safeDays * 24 * 60 * 60 * 1000;
}

export { isSessionExpired };

export function getSessionCookieOptions(expiresAt) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  };
}

export async function createSession({ userId, activeWorkspaceId = null }) {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + getSessionTtlMs());

  const session = await prisma.session.create({
    data: {
      userId,
      tokenHash,
      activeWorkspaceId,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, getSessionCookieOptions(expiresAt));

  return { session, expiresAt };
}

export async function getAuthContext() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          lastLoginAt: true,
        },
      },
    },
  });

  if (!session || !session.user || !session.user.isActive) {
    return null;
  }

  if (isSessionExpired(session.expiresAt)) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  let workspaceId = session.activeWorkspaceId;
  let member = null;

  if (workspaceId) {
    member = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: session.user.id,
        },
      },
      include: {
        workspace: true,
        permissions: { select: { permission: true } },
        dataScopes: { select: { resource: true, viewScope: true, manageScope: true } },
      },
    });
  }

  if (!member) {
    member = await prisma.workspaceMember.findFirst({
      where: {
        userId: session.user.id,
        status: "active",
      },
      orderBy: { joinedAt: "asc" },
      include: {
        workspace: true,
        permissions: { select: { permission: true } },
        dataScopes: { select: { resource: true, viewScope: true, manageScope: true } },
      },
    });
    if (member) {
      workspaceId = member.workspaceId;
      await prisma.session.update({
        where: { id: session.id },
        data: { activeWorkspaceId: workspaceId },
      });
    }
  }

  return {
    session: { ...session, activeWorkspaceId: workspaceId },
    user: session.user,
    workspace: member?.workspace || null,
    member,
  };
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    await prisma.session.deleteMany({ where: { tokenHash } });
  }
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    ...getSessionCookieOptions(new Date(0)),
    maxAge: 0,
  });
}
