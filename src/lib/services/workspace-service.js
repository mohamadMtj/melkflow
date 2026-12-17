import { prisma } from "../db/prisma.js";
import {
  DATA_SCOPE_RESOURCES,
  expandPreset,
  resolveInviteGrant,
  validatePermissionGrant,
  validateScopeGrant,
} from "../auth/permissions.js";
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  normalizeEmail,
  verifyPassword,
} from "../auth/crypto.js";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function createWorkspaceWithOwner({
  ownerUserId,
  name,
  city = "تهران",
  phone = "",
  address = "",
  ownerTitle = "مالک دفتر",
}) {
  return prisma.$transaction(async (tx) => {
    const workspace = await tx.workspace.create({
      data: {
        name,
        city,
        phone,
        address,
      },
    });

    const ownerMember = await tx.workspaceMember.create({
      data: {
        workspaceId: workspace.id,
        userId: ownerUserId,
        role: "owner",
        status: "active",
        permissionPreset: "full",
        title: ownerTitle,
        joinedAt: new Date(),
        lastActiveAt: new Date(),
      },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: workspace.id,
        actorId: ownerMember.id,
        type: "workspace",
        title: "فضای کاری ایجاد شد",
        description: `فضای کاری «${workspace.name}» راه‌اندازی شد.`,
        targetType: "workspace",
        targetId: workspace.id,
      },
    });

    return { workspace, ownerMember };
  });
}

export async function inviteWorkspaceMember({
  actor,
  email,
  role = "agent",
  title,
  preset,
  permissions,
  scopes,
  db = prisma,
}) {
  const normalizedEmail = normalizeEmail(email);
  const grant = resolveInviteGrant({
    actor,
    requestedRole: role,
    requestedPreset: preset,
    requestedPermissions: permissions,
    requestedScopes: scopes,
  });

  if (!grant.ok) {
    return grant;
  }

  const rawToken = generateOpaqueToken(32);
  const inviteTokenHash = hashToken(rawToken);
  const now = new Date();
  const inviteExpiresAt = new Date(now.getTime() + INVITE_TTL_MS);
  const resolvedTitle = title || (grant.role === "manager" ? "مدیر" : "مشاور");

  try {
    const member = await db.$transaction(async (tx) => {
      const existingByUserEmail = await tx.workspaceMember.findFirst({
        where: {
          workspaceId: actor.workspaceId,
          user: { email: normalizedEmail },
        },
        select: { id: true, status: true },
      });

      if (existingByUserEmail) {
        throw Object.assign(new Error("DUPLICATE_MEMBER"), {
          code: "DUPLICATE_MEMBER",
          status: 409,
          userMessage: "کاربری با این ایمیل هم‌اکنون در این فضای کاری عضو است.",
        });
      }

      const existingByInviteEmail = await tx.workspaceMember.findUnique({
        where: {
          workspaceId_invitedEmail: {
            workspaceId: actor.workspaceId,
            invitedEmail: normalizedEmail,
          },
        },
        select: { id: true, status: true, inviteRevokedAt: true, inviteExpiresAt: true },
      });

      const isActiveInvite =
        existingByInviteEmail &&
        !existingByInviteEmail.inviteRevokedAt &&
        existingByInviteEmail.inviteExpiresAt &&
        existingByInviteEmail.inviteExpiresAt > now;

      if (isActiveInvite) {
        throw Object.assign(new Error("DUPLICATE_INVITE"), {
          code: "DUPLICATE_INVITE",
          status: 409,
          userMessage: "برای این ایمیل قبلاً دعوت‌نامه فعال ارسال شده است.",
        });
      }

      let targetMember;
      if (existingByInviteEmail) {
        const reused = await tx.workspaceMember.updateMany({
          where: {
            id: existingByInviteEmail.id,
            workspaceId: actor.workspaceId,
            status: "invited",
          },
          data: {
            role: grant.role,
            permissionPreset: grant.preset,
            title: resolvedTitle,
            inviteTokenHash,
            inviteExpiresAt,
            inviteRevokedAt: null,
            invitedAt: now,
          },
        });

        if (reused.count !== 1) {
          throw Object.assign(new Error("INVITE_STATE_CHANGED"), {
            code: "INVITE_STATE_CHANGED",
            status: 409,
            userMessage: "وضعیت دعوت‌نامه هم‌زمان تغییر کرده است.",
          });
        }

        await tx.workspaceMemberPermission.deleteMany({
          where: { memberId: existingByInviteEmail.id },
        });
        await tx.workspaceMemberDataScope.deleteMany({
          where: { memberId: existingByInviteEmail.id },
        });

        targetMember = await tx.workspaceMember.findUnique({
          where: { id: existingByInviteEmail.id },
        });
      } else {
        targetMember = await tx.workspaceMember.create({
          data: {
            workspaceId: actor.workspaceId,
            invitedEmail: normalizedEmail,
            role: grant.role,
            status: "invited",
            permissionPreset: grant.preset,
            title: resolvedTitle,
            inviteTokenHash,
            inviteExpiresAt,
            inviteRevokedAt: null,
            invitedAt: now,
          },
        });
      }

      if (grant.permissions.length) {
        await tx.workspaceMemberPermission.createMany({
          data: grant.permissions.map((permission) => ({
            memberId: targetMember.id,
            permission,
            grantedById: actor.id,
          })),
        });
      }

      await tx.workspaceMemberDataScope.createMany({
        data: DATA_SCOPE_RESOURCES.map((res) => ({
          memberId: targetMember.id,
          resource: res.key,
          viewScope: grant.scopes[res.key].viewScope,
          manageScope: res.supportsManage ? grant.scopes[res.key].manageScope : null,
        })),
      });

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          actorId: actor.id,
          type: "team",
          title: existingByInviteEmail ? "دعوت‌نامه مجدداً ثبت شد" : "دعوت‌نامه ارسال شد",
          description: `دعوت عضویت برای ${normalizedEmail} ثبت شد.`,
          targetType: "team",
          targetId: targetMember.id,
        },
      });

      return targetMember;
    });

    return { ok: true, member, inviteExpiresAt, rawToken };
  } catch (error) {
    if (error?.status) {
      return { ok: false, status: error.status, code: error.code, error: error.userMessage };
    }
    if (error?.code === "P2002") {
      return {
        ok: false,
        status: 409,
        code: "DUPLICATE_INVITE",
        error: "دعوت‌نامه یا عضویت تکراری در این فضای کاری مجاز نیست.",
      };
    }
    throw error;
  }
}

export async function resendWorkspaceInvite({ actor, targetMemberId, db = prisma }) {
  const target = await db.workspaceMember.findFirst({
    where: { id: targetMemberId, workspaceId: actor.workspaceId },
  });

  if (!target) {
    return { ok: false, status: 404, error: "دعوت‌نامه مورد نظر یافت نشد." };
  }
  if (target.status !== "invited") {
    return { ok: false, status: 409, error: "فقط دعوت‌نامه‌های در انتظار قابل ارسال مجدد هستند." };
  }

  const rawToken = generateOpaqueToken(32);
  const inviteTokenHash = hashToken(rawToken);
  const now = new Date();
  const inviteExpiresAt = new Date(now.getTime() + INVITE_TTL_MS);

  const updated = await db.$transaction(async (tx) => {
    const result = await tx.workspaceMember.updateMany({
      where: {
        id: target.id,
        workspaceId: actor.workspaceId,
        status: "invited",
      },
      data: {
        inviteTokenHash,
        inviteExpiresAt,
        inviteRevokedAt: null,
        invitedAt: now,
      },
    });
    if (result.count !== 1) return null;

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "team",
        title: "دعوت‌نامه دوباره ارسال شد",
        description: `دعوت‌نامه ${target.invitedEmail || ""} تمدید و بازارسال شد.`,
        targetType: "team",
        targetId: target.id,
      },
    });

    return tx.workspaceMember.findUnique({ where: { id: target.id } });
  });

  if (!updated) {
    return { ok: false, status: 409, error: "وضعیت دعوت‌نامه تغییر کرده است." };
  }

  return { ok: true, member: updated, inviteExpiresAt, rawToken };
}

export async function revokeWorkspaceInvite({ actor, targetMemberId, db = prisma }) {
  const target = await db.workspaceMember.findFirst({
    where: { id: targetMemberId, workspaceId: actor.workspaceId },
  });

  if (!target) {
    return { ok: false, status: 404, error: "دعوت‌نامه مورد نظر یافت نشد." };
  }
  if (target.status !== "invited") {
    return { ok: false, status: 409, error: "فقط دعوت‌نامه‌های در انتظار قابل ابطال هستند." };
  }

  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.workspaceMember.updateMany({
      where: {
        id: target.id,
        workspaceId: actor.workspaceId,
        status: "invited",
      },
      data: {
        inviteRevokedAt: now,
        inviteTokenHash: null,
      },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "team",
        title: "دعوت‌نامه باطل شد",
        description: `دعوت‌نامه ${target.invitedEmail || ""} باطل شد.`,
        targetType: "team",
        targetId: target.id,
      },
    });
  });

  return { ok: true };
}

export async function acceptWorkspaceInvite({
  rawToken,
  authenticatedUser = null,
  name,
  password,
  phone,
  db = prisma,
}) {
  const inviteTokenHash = hashToken(rawToken);
  const now = new Date();

  const candidate = await db.workspaceMember.findUnique({
    where: { inviteTokenHash },
    include: { workspace: true },
  });

  if (
    !candidate ||
    candidate.status !== "invited" ||
    candidate.inviteRevokedAt ||
    !candidate.inviteExpiresAt ||
    candidate.inviteExpiresAt <= now ||
    !candidate.invitedEmail
  ) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_OR_EXPIRED_INVITE",
      error: "دعوت‌نامه نامعتبر یا منقضی شده است.",
    };
  }

  const normalizedEmail = normalizeEmail(candidate.invitedEmail);
  const existingUser = await db.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (existingUser) {
    if (!authenticatedUser) {
      return {
        ok: false,
        status: 401,
        code: "AUTH_REQUIRED_FOR_EXISTING_USER",
        error: "برای پذیرش این دعوت‌نامه ابتدا با حساب کاربری خود وارد شوید.",
      };
    }
    if (
      authenticatedUser.id !== existingUser.id ||
      normalizeEmail(authenticatedUser.email) !== normalizedEmail
    ) {
      return {
        ok: false,
        status: 403,
        code: "INVITE_EMAIL_MISMATCH",
        error: "این دعوت‌نامه متعلق به ایمیل دیگری است.",
      };
    }
    if (!existingUser.isActive) {
      return { ok: false, status: 403, code: "USER_INACTIVE", error: "حساب کاربری غیرفعال است." };
    }
  } else {
    if (!name || !password) {
      return {
        ok: false,
        status: 400,
        code: "ACCOUNT_DETAILS_REQUIRED",
        error: "برای ساخت حساب کاربری جدید، نام و رمز عبور الزامی است.",
      };
    }
  }

  const passwordHash = !existingUser && password ? await hashPassword(password) : null;

  try {
    return await db.$transaction(async (tx) => {
      let user = existingUser;
      let isNewUser = false;

      if (!user) {
        user = await tx.user.create({
          data: {
            name: name.trim(),
            email: normalizedEmail,
            phone: phone?.trim() || null,
            passwordHash,
            isActive: true,
          },
        });
        isNewUser = true;
      }

      const existingMembership = await tx.workspaceMember.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId: candidate.workspaceId,
            userId: user.id,
          },
        },
      });

      if (existingMembership) {
        return {
          ok: false,
          status: 409,
          code: "ALREADY_MEMBER",
          error: "این کاربر قبلاً در فضای کاری عضو شده است.",
        };
      }

      const claimed = await tx.workspaceMember.updateMany({
        where: {
          id: candidate.id,
          status: "invited",
          inviteTokenHash,
          inviteRevokedAt: null,
          inviteExpiresAt: { gt: now },
        },
        data: {
          userId: user.id,
          status: "active",
          invitedEmail: null,
          inviteTokenHash: null,
          inviteExpiresAt: null,
          inviteRevokedAt: null,
          joinedAt: now,
          lastActiveAt: now,
        },
      });

      if (claimed.count !== 1) {
        return {
          ok: false,
          status: 409,
          code: "INVITE_ALREADY_USED",
          error: "این دعوت‌نامه قبلاً استفاده یا منقضی شده است.",
        };
      }

      const member = await tx.workspaceMember.findUnique({
        where: { id: candidate.id },
        include: {
          workspace: true,
          permissions: { select: { permission: true } },
          dataScopes: { select: { resource: true, viewScope: true, manageScope: true } },
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: candidate.workspaceId,
          actorId: member.id,
          type: "team",
          title: "دعوت‌نامه پذیرفته شد",
          description: `${user.name} به فضای کاری پیوست.`,
          targetType: "team",
          targetId: member.id,
        },
      });

      return { ok: true, isNewUser, user, member };
    });
  } catch (error) {
    if (error?.code === "P2002") {
      return {
        ok: false,
        status: 409,
        code: "CONCURRENT_USER_OR_INVITE",
        error: "این دعوت‌نامه هم‌زمان در حال پردازش است یا حساب کاربری قبلاً ایجاد شده است.",
      };
    }
    throw error;
  }
}

export async function updateMemberPermissions({
  actor,
  targetMemberId,
  preset,
  permissions,
}) {
  const targetMember = await prisma.workspaceMember.findFirst({
    where: { id: targetMemberId, workspaceId: actor.workspaceId },
  });

  const validation = validatePermissionGrant({
    actor,
    targetMember,
    requestedPreset: preset,
    requestedPermissions: permissions,
  });

  if (!validation.ok) return validation;

  await prisma.$transaction(async (tx) => {
    await tx.workspaceMemberPermission.deleteMany({
      where: { memberId: targetMember.id },
    });

    if (validation.permissions.length) {
      await tx.workspaceMemberPermission.createMany({
        data: validation.permissions.map((permission) => ({
          memberId: targetMember.id,
          permission,
          grantedById: actor.id,
        })),
      });
    }

    await tx.workspaceMember.update({
      where: { id: targetMember.id },
      data: { permissionPreset: validation.preset },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "team",
        title: "دسترسی‌های عضو تیم به‌روزرسانی شد",
        description: `دسترسی‌های عضو تیم با پیش‌تنظیم ${validation.preset} تنظیم شد.`,
        targetType: "team",
        targetId: targetMember.id,
      },
    });
  });

  return {
    ok: true,
    memberId: targetMember.id,
    permissionPreset: validation.preset,
    permissions: validation.permissions,
  };
}

export async function updateMemberScopes({ actor, targetMemberId, scopes }) {
  const targetMember = await prisma.workspaceMember.findFirst({
    where: { id: targetMemberId, workspaceId: actor.workspaceId },
  });

  const validation = validateScopeGrant({
    actor,
    targetMember,
    requestedScopes: scopes,
  });

  if (!validation.ok) return validation;

  await prisma.$transaction(async (tx) => {
    for (const item of validation.scopes) {
      await tx.workspaceMemberDataScope.upsert({
        where: {
          memberId_resource: {
            memberId: targetMember.id,
            resource: item.resource,
          },
        },
        update: {
          viewScope: item.viewScope,
          manageScope: item.manageScope,
        },
        create: {
          memberId: targetMember.id,
          resource: item.resource,
          viewScope: item.viewScope,
          manageScope: item.manageScope,
        },
      });
    }

    await tx.workspaceMember.update({
      where: { id: targetMember.id },
      data: { permissionPreset: "custom" },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "team",
        title: "محدوده داده عضو تیم تغییر کرد",
        description: "محدوده مشاهده و مدیریت داده‌ها به‌روزرسانی شد.",
        targetType: "team",
        targetId: targetMember.id,
      },
    });
  });

  const updatedScopes = await prisma.workspaceMemberDataScope.findMany({
    where: { memberId: targetMember.id },
    select: { resource: true, viewScope: true, manageScope: true },
  });

  return {
    ok: true,
    memberId: targetMember.id,
    permissionPreset: "custom",
    scopes: updatedScopes,
  };
}

export async function transferWorkspaceOwnership({
  actor,
  actorUserId,
  targetMemberId,
  currentPassword,
}) {
  if (!actor || actor.role !== "owner" || actor.status !== "active") {
    return { ok: false, status: 403, error: "فقط مالک فعال می‌تواند مالکیت را منتقل کند." };
  }
  if (actor.id === targetMemberId) {
    return { ok: false, status: 400, error: "کاربر مقصد نمی‌تواند خود شما باشد." };
  }

  const ownerUser = await prisma.user.findUnique({
    where: { id: actorUserId },
    select: { id: true, passwordHash: true, isActive: true },
  });
  if (!ownerUser || !ownerUser.isActive) {
    return { ok: false, status: 403, error: "حساب کاربری معتبر نیست." };
  }

  const passwordValid = await verifyPassword(currentPassword, ownerUser.passwordHash);
  if (!passwordValid) {
    return { ok: false, status: 403, error: "رمز عبور فعلی نادرست است." };
  }

  const fullPreset = expandPreset("full");

  return prisma.$transaction(async (tx) => {
    const demoted = await tx.workspaceMember.updateMany({
      where: {
        id: actor.id,
        workspaceId: actor.workspaceId,
        role: "owner",
        status: "active",
      },
      data: {
        role: "manager",
        permissionPreset: "full",
      },
    });

    if (demoted.count !== 1) {
      return { ok: false, status: 409, error: "درخواست انتقال مالکیت هم‌زمان رخ داده است." };
    }

    const target = await tx.workspaceMember.findFirst({
      where: {
        id: targetMemberId,
        workspaceId: actor.workspaceId,
        status: "active",
        userId: { not: null },
      },
    });

    if (!target) {
      throw Object.assign(new Error("TARGET_NOT_ELIGIBLE"), {
        status: 404,
        userMessage: "عضو فعال واجد شرایط برای دریافت مالکیت یافت نشد.",
      });
    }

    await tx.workspaceMemberPermission.deleteMany({
      where: { memberId: actor.id },
    });

    await tx.workspaceMemberPermission.createMany({
      data: fullPreset.permissions.map((permission) => ({
        memberId: actor.id,
        permission,
        grantedById: target.id,
      })),
    });

    for (const res of DATA_SCOPE_RESOURCES) {
      await tx.workspaceMemberDataScope.upsert({
        where: {
          memberId_resource: {
            memberId: actor.id,
            resource: res.key,
          },
        },
        update: {
          viewScope: fullPreset.scopes[res.key].viewScope,
          manageScope: fullPreset.scopes[res.key].manageScope,
        },
        create: {
          memberId: actor.id,
          resource: res.key,
          viewScope: fullPreset.scopes[res.key].viewScope,
          manageScope: fullPreset.scopes[res.key].manageScope,
        },
      });
    }

    await tx.workspaceMember.update({
      where: { id: target.id },
      data: { role: "owner" },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "team",
        title: "انتقال مالکیت فضای کاری",
        description: "مالکیت فضای کاری به عضو جدید منتقل شد.",
        targetType: "team",
        targetId: target.id,
      },
    });

    return { ok: true, newOwnerMemberId: target.id, previousOwnerMemberId: actor.id };
  }).catch((error) => {
    if (error?.status) {
      return { ok: false, status: error.status, error: error.userMessage };
    }
    throw error;
  });
}
