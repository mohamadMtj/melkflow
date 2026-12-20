export const PERMISSION_GROUPS = [
  {
    key: "properties",
    label: "فایل‌های ملکی",
    permissions: [
      { key: "properties.view", label: "مشاهده فایل‌ها" },
      { key: "properties.create", label: "ثبت فایل جدید" },
      { key: "properties.edit", label: "ویرایش فایل و وضعیت" },
      { key: "properties.delete", label: "حذف فایل" },
      { key: "properties.owners.view", label: "مشاهده مالک و سپرده‌گذار ملک" },
      { key: "properties.owners.manage", label: "مدیریت مالک و سپرده‌گذار ملک" },
    ],
  },
  {
    key: "customers",
    label: "مشتریان (CRM)",
    permissions: [
      { key: "customers.view", label: "مشاهده مشتریان" },
      { key: "customers.create", label: "ثبت مشتری جدید" },
      { key: "customers.edit", label: "ویرایش اطلاعات مشتری" },
      { key: "customers.delete", label: "حذف مشتری" },
    ],
  },
  {
    key: "customerInteractions",
    label: "تعاملات مشتری",
    permissions: [
      { key: "customers.interactions.create", label: "ثبت تعامل و پیشنهاد ملک" },
      { key: "customers.interactions.edit", label: "ویرایش تعامل" },
      { key: "customers.interactions.delete", label: "حذف تعامل" },
    ],
  },
  {
    key: "followups",
    label: "پیگیری‌ها",
    permissions: [
      { key: "followups.view", label: "مشاهده پیگیری‌ها" },
      { key: "followups.create", label: "ثبت پیگیری" },
      { key: "followups.edit", label: "ویرایش و تکمیل پیگیری" },
      { key: "followups.delete", label: "حذف پیگیری" },
    ],
  },
  {
    key: "team",
    label: "تیم و دسترسی‌ها",
    permissions: [
      { key: "team.view", label: "مشاهده اعضای تیم" },
      { key: "team.invite", label: "دعوت عضو جدید" },
      { key: "team.edit", label: "ویرایش نقش و اطلاعات عضو" },
      { key: "team.suspend", label: "تعلیق و فعال‌سازی عضو" },
      { key: "team.permissions.manage", label: "مدیریت دسترسی‌ها و محدوده داده" },
    ],
  },
  {
    key: "reports",
    label: "گزارش‌ها",
    permissions: [{ key: "reports.view", label: "مشاهده آمار داشبورد و گزارش‌ها" }],
  },
  {
    key: "workspace",
    label: "فضای کاری",
    permissions: [
      { key: "workspace.view", label: "مشاهده تنظیمات دفتر" },
      { key: "workspace.edit", label: "ویرایش تنظیمات دفتر" },
    ],
  },
  {
    key: "sharing",
    label: "اشتراک‌گذاری عمومی",
    permissions: [
      { key: "sharing.create", label: "ساخت لینک عمومی ملک" },
      { key: "sharing.revoke", label: "لغو لینک عمومی ملک" },
    ],
  },
  {
    key: "visits",
    label: "بازدیدهای ملکی",
    permissions: [
      { key: "visits.view", label: "مشاهده بازدیدها" },
      { key: "visits.create", label: "ثبت بازدید جدید" },
      { key: "visits.edit", label: "ویرایش و ثبت بازخورد بازدید" },
      { key: "visits.private_notes.view", label: "مشاهده یادداشت محرمانه و استراتژی بازدید" },
      { key: "visits.delete", label: "لغو بازدید" },
    ],
  },
  {
    key: "transactions",
    label: "معاملات قطعی",
    permissions: [
      { key: "transactions.view", label: "مشاهده معاملات" },
      { key: "transactions.create", label: "ثبت معامله جدید" },
      { key: "transactions.edit", label: "ویرایش و تکمیل معامله" },
      { key: "transactions.private.view", label: "مشاهده کمیسیون و یادداشت محرمانه معامله" },
      { key: "transactions.cancel", label: "لغو معامله در جریان" },
      { key: "transactions.reverse", label: "اصلاح یا برگشت معامله تکمیل‌شده" },
    ],
  },
];

export const ALL_PERMISSION_KEYS = PERMISSION_GROUPS.flatMap((group) =>
  group.permissions.map((item) => item.key),
);

const PERMISSION_SET = new Set(ALL_PERMISSION_KEYS);

export const DATA_SCOPE_RESOURCES = [
  { key: "properties", label: "فایل‌های ملکی", ownerField: "agentId", supportsManage: true },
  { key: "customers", label: "مشتریان", ownerField: "agentId", supportsManage: true },
  {
    key: "customerInteractions",
    label: "تعاملات مشتری",
    ownerField: "actorId",
    supportsManage: true,
  },
  { key: "followups", label: "پیگیری‌ها", ownerField: "assigneeId", supportsManage: true },
  { key: "visits", label: "بازدیدهای ملکی", ownerField: "agentId", supportsManage: true },
  { key: "transactions", label: "معاملات قطعی", ownerField: "agentId", supportsManage: true },
  { key: "reports", label: "گزارش‌ها و داشبورد", ownerField: null, supportsManage: false },
];

const RESOURCE_MAP = new Map(DATA_SCOPE_RESOURCES.map((item) => [item.key, item]));

export const DATA_SCOPES = ["own", "workspace"];

const SCOPE_RANK = { own: 1, workspace: 2 };

export const PRESET_DEFINITIONS = {
  restricted: {
    key: "restricted",
    label: "دسترسی محدود",
    permissions: [
      "properties.view",
      "customers.view",
      "customers.interactions.create",
      "followups.view",
      "followups.create",
      "followups.edit",
      "visits.view",
      "visits.create",
      "visits.edit",
      "workspace.view",
    ],
    defaultViewScope: "own",
    defaultManageScope: "own",
  },
  standard: {
    key: "standard",
    label: "دسترسی استاندارد",
    permissions: [
      "properties.view",
      "properties.create",
      "properties.edit",
      "properties.owners.view",
      "properties.owners.manage",
      "customers.view",
      "customers.create",
      "customers.edit",
      "customers.interactions.create",
      "customers.interactions.edit",
      "followups.view",
      "followups.create",
      "followups.edit",
      "visits.view",
      "visits.create",
      "visits.edit",
      "transactions.view",
      "transactions.create",
      "sharing.create",
      "team.view",
      "workspace.view",
    ],
    defaultViewScope: "workspace",
    defaultManageScope: "own",
  },
  full: {
    key: "full",
    label: "دسترسی کامل عملیاتی",
    permissions: ALL_PERMISSION_KEYS.filter((key) => key !== "workspace.edit"),
    defaultViewScope: "workspace",
    defaultManageScope: "workspace",
  },
};

export function isValidPermissionKey(key) {
  return typeof key === "string" && PERMISSION_SET.has(key);
}

export function isValidScopeResource(resource) {
  return typeof resource === "string" && RESOURCE_MAP.has(resource);
}

export function isValidDataScope(scope) {
  return scope === "own" || scope === "workspace";
}

export function expandPreset(presetKey) {
  const def = PRESET_DEFINITIONS[presetKey];
  if (!def) return null;

  const scopes = {};
  for (const res of DATA_SCOPE_RESOURCES) {
    scopes[res.key] = {
      viewScope: def.defaultViewScope,
      manageScope: res.supportsManage ? def.defaultManageScope : null,
    };
  }

  return {
    preset: def.key,
    permissions: [...def.permissions],
    scopes,
  };
}

export function resolveActorPermissions(actor) {
  if (!actor || actor.status !== "active") return new Set();
  if (actor.role === "owner") return new Set(ALL_PERMISSION_KEYS);

  const list = Array.isArray(actor.permissions) ? actor.permissions : [];
  const keys = list
    .map((entry) => (typeof entry === "string" ? entry : entry?.permission))
    .filter(isValidPermissionKey);
  return new Set(keys);
}

export function resolveActorScopes(actor) {
  const result = {};
  const isOwner = actor?.status === "active" && actor?.role === "owner";

  for (const res of DATA_SCOPE_RESOURCES) {
    if (isOwner) {
      result[res.key] = {
        viewScope: "workspace",
        manageScope: res.supportsManage ? "workspace" : null,
      };
      continue;
    }

    const stored = Array.isArray(actor?.dataScopes)
      ? actor.dataScopes.find((item) => item.resource === res.key)
      : actor?.scopes?.[res.key];

    result[res.key] = {
      viewScope: isValidDataScope(stored?.viewScope) ? stored.viewScope : "own",
      manageScope: res.supportsManage
        ? isValidDataScope(stored?.manageScope)
          ? stored.manageScope
          : "own"
        : null,
    };
  }

  return result;
}

export function hasPermission(actor, permissionKey) {
  if (!isValidPermissionKey(permissionKey)) return false;
  return resolveActorPermissions(actor).has(permissionKey);
}

export function getEffectiveScope(actor, resource) {
  if (!isValidScopeResource(resource)) return null;
  return resolveActorScopes(actor)[resource];
}

export function buildScopeWhere(actor, resource, mode = "view") {
  if (!actor?.workspaceId || !actor?.id) {
    throw new Error("Authenticated workspace member is required");
  }
  const meta = RESOURCE_MAP.get(resource);
  if (!meta) {
    throw new Error(`Unknown scope resource: ${resource}`);
  }

  const effective = getEffectiveScope(actor, resource);
  const scope = mode === "manage" ? effective.manageScope : effective.viewScope;

  const where = { workspaceId: actor.workspaceId };
  if (scope === "own" && meta.ownerField) {
    where[meta.ownerField] = actor.id;
  }
  return where;
}

function minScope(a, b) {
  if (!a || !b) return "own";
  return SCOPE_RANK[a] <= SCOPE_RANK[b] ? a : b;
}

export function validatePermissionGrant({
  actor,
  targetMember,
  requestedPreset,
  requestedPermissions,
}) {
  if (!actor || actor.status !== "active") {
    return { ok: false, status: 403, error: "عضویت شما فعال نیست." };
  }
  if (!targetMember || targetMember.workspaceId !== actor.workspaceId) {
    return { ok: false, status: 404, error: "عضو مورد نظر در این فضای کاری یافت نشد." };
  }
  if (targetMember.role === "owner") {
    return { ok: false, status: 403, error: "دسترسی‌های مالک قابل تغییر نیست." };
  }
  if (actor.role !== "owner" && actor.id === targetMember.id) {
    return { ok: false, status: 403, error: "امکان تغییر دسترسی‌های خودتان وجود ندارد." };
  }
  if (actor.role !== "owner" && !hasPermission(actor, "team.permissions.manage")) {
    return { ok: false, status: 403, error: "مجوز مدیریت دسترسی‌های تیم را ندارید." };
  }

  let nextPreset = requestedPreset;
  let nextPermissions = requestedPermissions;

  if (requestedPreset && requestedPreset !== "custom") {
    const expanded = expandPreset(requestedPreset);
    if (!expanded) {
      return { ok: false, status: 400, error: "پیش‌تنظیم دسترسی نامعتبر است." };
    }
    nextPermissions = expanded.permissions;
  } else {
    nextPreset = "custom";
    if (!Array.isArray(nextPermissions)) {
      return { ok: false, status: 400, error: "فهرست دسترسی‌ها نامعتبر است." };
    }
  }

  const uniquePermissions = [...new Set(nextPermissions)];
  for (const key of uniquePermissions) {
    if (!isValidPermissionKey(key)) {
      return { ok: false, status: 400, error: `کلید دسترسی نامعتبر است: ${key}` };
    }
  }

  if (actor.role !== "owner") {
    const actorPerms = resolveActorPermissions(actor);
    for (const key of uniquePermissions) {
      if (!actorPerms.has(key)) {
        return {
          ok: false,
          status: 403,
          error: "امکان اعطای دسترسی‌ای که خودتان فاقد آن هستید وجود ندارد.",
        };
      }
    }
  }

  return {
    ok: true,
    preset: nextPreset,
    permissions: uniquePermissions,
  };
}

export function validateScopeGrant({ actor, targetMember, requestedScopes }) {
  if (!actor || actor.status !== "active") {
    return { ok: false, status: 403, error: "عضویت شما فعال نیست." };
  }
  if (!targetMember || targetMember.workspaceId !== actor.workspaceId) {
    return { ok: false, status: 404, error: "عضو مورد نظر در این فضای کاری یافت نشد." };
  }
  if (targetMember.role === "owner") {
    return { ok: false, status: 403, error: "محدوده داده مالک قابل تغییر نیست." };
  }
  if (actor.role !== "owner" && actor.id === targetMember.id) {
    return { ok: false, status: 403, error: "امکان تغییر محدوده داده خودتان وجود ندارد." };
  }
  if (actor.role !== "owner" && !hasPermission(actor, "team.permissions.manage")) {
    return { ok: false, status: 403, error: "مجوز مدیریت دسترسی‌های تیم را ندارید." };
  }
  if (!Array.isArray(requestedScopes) || requestedScopes.length === 0) {
    return { ok: false, status: 400, error: "محدوده‌های داده نامعتبر است." };
  }

  const actorScopes = resolveActorScopes(actor);
  const validated = [];

  for (const item of requestedScopes) {
    const meta = RESOURCE_MAP.get(item?.resource);
    if (!meta) {
      return { ok: false, status: 400, error: `منبع محدوده نامعتبر است: ${item?.resource}` };
    }
    if (!isValidDataScope(item.viewScope)) {
      return { ok: false, status: 400, error: "مقدار viewScope نامعتبر است." };
    }
    if (!meta.supportsManage && item.manageScope !== null && item.manageScope !== undefined) {
      return {
        ok: false,
        status: 400,
        error: `منبع ${meta.key} دارای محدوده مدیریت نیست.`,
      };
    }
    if (meta.supportsManage && !isValidDataScope(item.manageScope)) {
      return { ok: false, status: 400, error: "مقدار manageScope نامعتبر است." };
    }

    if (actor.role !== "owner") {
      const actorResourceScope = actorScopes[meta.key];
      if (SCOPE_RANK[item.viewScope] > SCOPE_RANK[actorResourceScope.viewScope]) {
        return {
          ok: false,
          status: 403,
          error: "محدوده مشاهده درخواستی از محدوده فعلی شما گسترده‌تر است.",
        };
      }
      if (
        meta.supportsManage &&
        SCOPE_RANK[item.manageScope] > SCOPE_RANK[actorResourceScope.manageScope]
      ) {
        return {
          ok: false,
          status: 403,
          error: "محدوده مدیریت درخواستی از محدوده فعلی شما گسترده‌تر است.",
        };
      }
    }

    validated.push({
      resource: meta.key,
      viewScope: item.viewScope,
      manageScope: meta.supportsManage ? item.manageScope : null,
    });
  }

  return { ok: true, scopes: validated };
}

export function resolveInviteGrant({
  actor,
  requestedRole = "agent",
  requestedPreset,
  requestedPermissions,
  requestedScopes,
}) {
  if (!actor || actor.status !== "active") {
    return { ok: false, status: 403, error: "عضویت شما فعال نیست." };
  }
  if (actor.role !== "owner" && !hasPermission(actor, "team.invite")) {
    return { ok: false, status: 403, error: "مجوز دعوت عضو جدید را ندارید." };
  }
  if (requestedRole === "owner") {
    return { ok: false, status: 403, error: "امکان دعوت عضو با نقش مالک وجود ندارد." };
  }
  if (requestedRole !== "manager" && requestedRole !== "agent") {
    return { ok: false, status: 400, error: "نقش انتخاب‌شده نامعتبر است." };
  }

  const canManagePermissions =
    actor.role === "owner" || hasPermission(actor, "team.permissions.manage");

  if (!canManagePermissions && (requestedPermissions || requestedScopes)) {
    return {
      ok: false,
      status: 403,
      error: "بدون مجوز مدیریت دسترسی‌ها نمی‌توانید دسترسی یا محدوده سفارشی تعیین کنید.",
    };
  }

  const presetKey = requestedPreset || (canManagePermissions ? "standard" : "restricted");

  if (!canManagePermissions) {
    const expanded = expandPreset(presetKey === "custom" ? "restricted" : presetKey);
    if (!expanded) {
      return { ok: false, status: 400, error: "پیش‌تنظیم نامعتبر است." };
    }

    const actorPerms = resolveActorPermissions(actor);
    const actorScopes = resolveActorScopes(actor);

    const intersectedPerms = expanded.permissions.filter((key) => actorPerms.has(key));
    const intersectedScopes = {};
    for (const res of DATA_SCOPE_RESOURCES) {
      const presetScope = expanded.scopes[res.key];
      const actorScope = actorScopes[res.key];
      intersectedScopes[res.key] = {
        viewScope: minScope(presetScope.viewScope, actorScope.viewScope),
        manageScope: res.supportsManage
          ? minScope(presetScope.manageScope, actorScope.manageScope)
          : null,
      };
    }

    const narrowed =
      intersectedPerms.length !== expanded.permissions.length ||
      DATA_SCOPE_RESOURCES.some((res) => {
        const p = expanded.scopes[res.key];
        const i = intersectedScopes[res.key];
        return p.viewScope !== i.viewScope || p.manageScope !== i.manageScope;
      });

    return {
      ok: true,
      role: requestedRole,
      preset: narrowed ? "custom" : expanded.preset,
      permissions: intersectedPerms,
      scopes: intersectedScopes,
    };
  }

  const basePreset =
    presetKey && presetKey !== "custom" ? expandPreset(presetKey) : expandPreset("standard");
  if (!basePreset) {
    return { ok: false, status: 400, error: "پیش‌تنظیم دسترسی نامعتبر است." };
  }

  const finalPermissions = Array.isArray(requestedPermissions)
    ? [...new Set(requestedPermissions)]
    : basePreset.permissions;

  for (const key of finalPermissions) {
    if (!isValidPermissionKey(key)) {
      return { ok: false, status: 400, error: `کلید دسترسی نامعتبر است: ${key}` };
    }
  }

  if (actor.role !== "owner") {
    const actorPerms = resolveActorPermissions(actor);
    for (const key of finalPermissions) {
      if (!actorPerms.has(key)) {
        return {
          ok: false,
          status: 403,
          error: "امکان اعطای دسترسی‌ای که خودتان فاقد آن هستید وجود ندارد.",
        };
      }
    }
  }

  const finalScopes = { ...basePreset.scopes };
  if (Array.isArray(requestedScopes)) {
    const actorScopes = resolveActorScopes(actor);
    for (const item of requestedScopes) {
      const meta = RESOURCE_MAP.get(item?.resource);
      if (!meta || !isValidDataScope(item.viewScope)) {
        return { ok: false, status: 400, error: "محدوده داده ارسالی نامعتبر است." };
      }
      if (meta.supportsManage && !isValidDataScope(item.manageScope)) {
        return { ok: false, status: 400, error: "محدوده مدیریت ارسالی نامعتبر است." };
      }
      if (actor.role !== "owner") {
        const actorResScope = actorScopes[meta.key];
        if (
          SCOPE_RANK[item.viewScope] > SCOPE_RANK[actorResScope.viewScope] ||
          (meta.supportsManage &&
            SCOPE_RANK[item.manageScope] > SCOPE_RANK[actorResScope.manageScope])
        ) {
          return {
            ok: false,
            status: 403,
            error: "محدوده داده درخواستی از محدوده فعلی شما گسترده‌تر است.",
          };
        }
      }
      finalScopes[meta.key] = {
        viewScope: item.viewScope,
        manageScope: meta.supportsManage ? item.manageScope : null,
      };
    }
  }

  return {
    ok: true,
    role: requestedRole,
    preset: requestedPermissions || requestedScopes ? "custom" : basePreset.preset,
    permissions: finalPermissions,
    scopes: finalScopes,
  };
}
