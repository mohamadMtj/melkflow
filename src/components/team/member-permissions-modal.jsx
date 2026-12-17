"use client";

import { useState } from "react";
import { AlertCircle, ChevronDown, ChevronUp, Lock, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/providers/toast-provider";

const PRESET_OPTIONS = [
  { value: "restricted", label: "دسترسی محدود" },
  { value: "standard", label: "دسترسی استاندارد" },
  { value: "full", label: "دسترسی کامل عملیاتی" },
  { value: "custom", label: "سفارشی" },
];

const SCOPE_OPTIONS = [
  { value: "own", label: "فقط موارد خودم" },
  { value: "workspace", label: "کل فضای کاری" },
];

const SCOPE_RANK = { own: 1, workspace: 2 };

export function MemberPermissionsModal({
  open,
  onClose,
  member,
  catalog,
  actorAuthorization,
  onUpdated,
}) {
  const { toast } = useToast();
  const [prevMemberId, setPrevMemberId] = useState(member?.id || null);
  const [preset, setPreset] = useState(member?.permissionPreset || "standard");
  const [permissions, setPermissions] = useState(() => new Set(member?.permissions || []));
  const [scopes, setScopes] = useState(() => member?.scopes || {});
  const [expandedGroups, setExpandedGroups] = useState(() => new Set(["properties", "customers"]));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  if (member && member.id !== prevMemberId) {
    setPrevMemberId(member.id);
    setPreset(member.permissionPreset || "standard");
    setPermissions(new Set(member.permissions || []));
    setScopes(member.scopes || {});
    setErrorMessage("");
  }

  if (!member || !catalog) return null;

  const isOwnerActor = actorAuthorization?.role === "owner";
  const actorPerms = new Set(actorAuthorization?.permissions || []);
  const actorScopes = actorAuthorization?.scopes || {};

  function canGrantPermission(key) {
    return isOwnerActor || actorPerms.has(key);
  }

  function canGrantScope(resourceKey, field, targetScope) {
    if (isOwnerActor) return true;
    const actorRes = actorScopes[resourceKey]?.[field];
    if (!actorRes) return targetScope === "own";
    return (SCOPE_RANK[targetScope] || 1) <= (SCOPE_RANK[actorRes] || 1);
  }

  function handlePresetChange(nextPreset) {
    setPreset(nextPreset);
    setErrorMessage("");
    if (nextPreset === "custom") return;

    const def = catalog.presets?.[nextPreset];
    if (!def) return;

    const nextPerms = def.permissions.filter((key) => canGrantPermission(key));
    setPermissions(new Set(nextPerms));

    const nextScopes = {};
    for (const res of catalog.resources || []) {
      const targetView = canGrantScope(res.key, "viewScope", def.defaultViewScope)
        ? def.defaultViewScope
        : "own";
      const targetManage = res.supportsManage
        ? canGrantScope(res.key, "manageScope", def.defaultManageScope)
          ? def.defaultManageScope
          : "own"
        : null;
      nextScopes[res.key] = {
        viewScope: targetView,
        manageScope: targetManage,
      };
    }
    setScopes(nextScopes);
  }

  function togglePermission(key) {
    if (!canGrantPermission(key)) return;
    setPreset("custom");
    setPermissions((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function updateResourceScope(resourceKey, field, value) {
    if (!canGrantScope(resourceKey, field, value)) return;
    setPreset("custom");
    setScopes((prev) => ({
      ...prev,
      [resourceKey]: {
        ...(prev[resourceKey] || { viewScope: "own", manageScope: "own" }),
        [field]: value,
      },
    }));
  }

  function toggleGroup(groupKey) {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  }

  async function handleSave(event) {
    event.preventDefault();
    if (saving) return;
    setErrorMessage("");
    setSaving(true);

    try {
      const permRes = await fetch(`/api/team/${member.id}/permissions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          preset,
          permissions: [...permissions],
        }),
      });
      const permPayload = await permRes.json().catch(() => ({}));
      if (!permRes.ok) {
        setErrorMessage(permPayload?.error?.message || "ذخیره مجوزها ناموفق بود.");
        return;
      }

      const scopePayloadBody = (catalog.resources || []).map((res) => ({
        resource: res.key,
        viewScope: scopes[res.key]?.viewScope || "own",
        manageScope: res.supportsManage ? scopes[res.key]?.manageScope || "own" : null,
      }));

      const scopeRes = await fetch(`/api/team/${member.id}/scopes`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ scopes: scopePayloadBody }),
      });
      const scopePayload = await scopeRes.json().catch(() => ({}));
      if (!scopeRes.ok) {
        setErrorMessage(scopePayload?.error?.message || "ذخیره محدوده داده ناموفق بود.");
        return;
      }

      toast({
        title: "دسترسی‌ها به‌روزرسانی شد",
        description: `تنظیمات دسترسی ${member.name} ذخیره شد.`,
        tone: "success",
      });
      onUpdated?.();
      onClose?.();
    } catch {
      setErrorMessage("ارتباط با سرور برقرار نشد.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`مدیریت دسترسی‌های ${member.name}`}
      description="مجوزهای عملیاتی و محدوده دسترسی به داده‌ها (Data Scope) به‌صورت مستقل تنظیم می‌شوند."
      size="lg"
    >
      <form onSubmit={handleSave} className="space-y-6">
        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-danger-line bg-danger-soft p-3.5 text-xs leading-6 text-danger"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-ivory-50 p-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1">
            <Select
              label="پیش‌تنظیم دسترسی (Preset)"
              value={preset}
              onChange={(event) => handlePresetChange(event.target.value)}
              options={PRESET_OPTIONS}
            />
          </div>
          <div className="flex items-center gap-2 pb-1">
            <Badge tone={preset === "custom" ? "warning" : "navy"}>
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {PRESET_OPTIONS.find((item) => item.value === preset)?.label || "سفارشی"}
            </Badge>
          </div>
        </div>

        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-bold text-ink">مجوزهای عملیاتی بر اساس ماژول</h3>
            <p className="mt-0.5 text-xs text-muted">
              تغییر دستی هر مجوز، پیش‌تنظیم را به «سفارشی» تغییر می‌دهد.
            </p>
          </div>

          <div className="space-y-2">
            {(catalog.groups || []).map((group) => {
              const isOpen = expandedGroups.has(group.key);
              const enabledInGroup = group.permissions.filter((p) => permissions.has(p.key)).length;

              return (
                <div key={group.key} className="overflow-hidden rounded-2xl border border-line bg-white">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    className="flex w-full items-center justify-between gap-3 bg-ivory-25 px-4 py-3 text-start transition-colors hover:bg-ivory-50"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-ink">{group.label}</span>
                      <Badge tone="neutral">
                        {enabledInGroup} / {group.permissions.length}
                      </Badge>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="size-4 text-muted" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="size-4 text-muted" aria-hidden="true" />
                    )}
                  </button>

                  {isOpen ? (
                    <div className="grid gap-3 border-t border-line p-4 sm:grid-cols-2">
                      {group.permissions.map((perm) => {
                        const allowed = canGrantPermission(perm.key);
                        return (
                          <div key={perm.key} className="flex items-center justify-between gap-2">
                            <Checkbox
                              label={perm.label}
                              checked={permissions.has(perm.key)}
                              disabled={!allowed}
                              onChange={() => togglePermission(perm.key)}
                            />
                            {!allowed ? (
                              <Lock
                                className="size-3.5 shrink-0 text-muted"
                                title="خارج از اختیارات شما"
                                aria-hidden="true"
                              />
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-bold text-ink">محدوده داده مستقل (Data Scope)</h3>
            <p className="mt-0.5 text-xs leading-6 text-muted">
              «فقط موارد خودم» دسترسی را به رکوردهای منتسب به همین عضو محدود می‌کند؛ «کل فضای کاری»
              امکان دسترسی به رکوردهای کل دفتر را (در صورت داشتن مجوز عملیاتی) فراهم می‌کند.
            </p>
          </div>

          <div className="space-y-2.5">
            {(catalog.resources || []).map((res) => {
              const current = scopes[res.key] || {
                viewScope: "own",
                manageScope: res.supportsManage ? "own" : null,
              };
              return (
                <div
                  key={res.key}
                  className="grid gap-3 rounded-2xl border border-line bg-ivory-25 p-3.5 sm:grid-cols-12 sm:items-center"
                >
                  <div className="sm:col-span-4">
                    <p className="text-sm font-bold text-ink">{res.label}</p>
                  </div>
                  <div className="sm:col-span-4">
                    <Select
                      label="محدوده مشاهده"
                      value={current.viewScope}
                      onChange={(event) =>
                        updateResourceScope(res.key, "viewScope", event.target.value)
                      }
                      options={SCOPE_OPTIONS.map((o) => ({
                        ...o,
                        disabled: !canGrantScope(res.key, "viewScope", o.value),
                      }))}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    {res.supportsManage ? (
                      <Select
                        label="محدوده ویرایش و حذف"
                        value={current.manageScope || "own"}
                        onChange={(event) =>
                          updateResourceScope(res.key, "manageScope", event.target.value)
                        }
                        options={SCOPE_OPTIONS.map((o) => ({
                          ...o,
                          disabled: !canGrantScope(res.key, "manageScope", o.value),
                        }))}
                      />
                    ) : (
                      <p className="text-xs text-muted sm:pt-5">فقط محدوده مشاهده دارد</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            انصراف
          </Button>
          <Button type="submit" loading={saving}>
            ذخیره تغییرات دسترسی
          </Button>
        </div>
      </form>
    </Modal>
  );
}
