"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Save, SlidersHorizontal, UserRound } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea, Toggle } from "@/components/ui/form";
import { PageLoading } from "@/components/ui/loading-state";
import { TeamRoleBadge } from "@/components/ui/status-badge";
import { Tabs } from "@/components/ui/tabs";
import { PROPERTY_STATUS_OPTIONS } from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

const SETTINGS_TABS = [
  { value: "workspace", label: "فضای کاری", icon: Building2 },
  { value: "profile", label: "پروفایل من", icon: UserRound },
  { value: "preferences", label: "ترجیحات برنامه", icon: SlidersHorizontal },
];

export function SettingsView({ initialTab = "workspace" }) {
  const { workspace, currentUser, preferences, hasPerm, syncWorkspace } = useAppState();
  const { toast } = useToast();

  const canEditWorkspace = hasPerm("workspace.edit");

  const [prevInitialTab, setPrevInitialTab] = useState(initialTab);
  const [tab, setTab] = useState(initialTab);

  if (prevInitialTab !== initialTab) {
    setPrevInitialTab(initialTab);
    setTab(initialTab);
  }

  const [loading, setLoading] = useState(true);
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [wsName, setWsName] = useState(workspace?.name || "");
  const [wsCity, setWsCity] = useState(workspace?.city || "");
  const [wsPhone, setWsPhone] = useState(workspace?.phone || "");
  const [wsAddress, setWsAddress] = useState(workspace?.address || "");

  const [defaultStatus, setDefaultStatus] = useState(preferences.defaultPropertyStatus || "active");
  const [pushReminders, setPushReminders] = useState(Boolean(preferences.pushFollowUpReminders));
  const [showDashboardFollowups, setShowDashboardFollowups] = useState(
    Boolean(preferences.showDashboardFollowUps),
  );

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    const res = await apiFetch("/api/workspace");
    if (res.ok && res.data?.workspace) {
      const ws = res.data.workspace;
      setWsName(ws.name || "");
      setWsCity(ws.city || "");
      setWsPhone(ws.phone || "");
      setWsAddress(ws.address || "");
      setDefaultStatus(ws.defaultPropertyStatus || "active");
      setPushReminders(Boolean(ws.pushFollowUpReminders));
      setShowDashboardFollowups(Boolean(ws.showDashboardFollowUps));
      syncWorkspace(ws);
    }
    setLoading(false);
  }, [syncWorkspace]);

  useEffect(() => {
    queueMicrotask(() => {
      loadWorkspace();
    });
  }, [loadWorkspace]);

  async function handleSaveWorkspace(event) {
    event.preventDefault();
    if (savingWorkspace || !canEditWorkspace) return;
    setSavingWorkspace(true);
    try {
      const res = await apiFetch("/api/workspace", {
        method: "PATCH",
        body: {
          name: wsName.trim(),
          city: wsCity.trim(),
          phone: wsPhone.trim(),
          address: wsAddress.trim(),
        },
      });
      if (!res.ok) {
        toast({ title: "ذخیره تنظیمات ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      syncWorkspace(res.data.workspace);
      toast({ title: "تنظیمات فضای کاری ذخیره شد", tone: "success" });
    } finally {
      setSavingWorkspace(false);
    }
  }

  async function handleSavePreference(patch) {
    if (savingPrefs || !canEditWorkspace) return;
    setSavingPrefs(true);
    try {
      const res = await apiFetch("/api/workspace", {
        method: "PATCH",
        body: patch,
      });
      if (!res.ok) {
        toast({ title: "ذخیره ترجیحات ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      const ws = res.data.workspace;
      setDefaultStatus(ws.defaultPropertyStatus || "active");
      setPushReminders(Boolean(ws.pushFollowUpReminders));
      setShowDashboardFollowups(Boolean(ws.showDashboardFollowUps));
      syncWorkspace(ws);
      toast({ title: "ترجیحات فضای کاری به‌روزرسانی شد", tone: "success" });
    } finally {
      setSavingPrefs(false);
    }
  }

  if (loading) {
    return <PageLoading label="در حال دریافت تنظیمات فضای کاری..." />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="پیکربندی"
        title="تنظیمات"
        description="اطلاعات دفتر املاک، مشخصات حساب کاربری و ترجیحات کاری خود را مدیریت کنید."
      />

      <Tabs
        tabs={SETTINGS_TABS}
        value={tab}
        onChange={setTab}
        variant="underline"
        ariaLabel="بخش‌های تنظیمات"
      />

      {tab === "workspace" ? (
        <Card className="max-w-2xl p-5 sm:p-6">
          <CardHeader className="pb-5">
            <div>
              <CardTitle>مشخصات دفتر و فضای کاری</CardTitle>
              <CardDescription>
                این اطلاعات در صفحه عمومی معرفی ملک و منوی کناری نمایش داده می‌شود.
              </CardDescription>
            </div>
          </CardHeader>

          <form onSubmit={handleSaveWorkspace} className="space-y-4">
            <Input
              label="نام دفتر / فضای کاری"
              required
              disabled={!canEditWorkspace}
              value={wsName}
              onChange={(event) => setWsName(event.target.value)}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="شهر"
                disabled={!canEditWorkspace}
                value={wsCity}
                onChange={(event) => setWsCity(event.target.value)}
              />
              <Input
                label="تلفن دفتر"
                dir="ltr"
                disabled={!canEditWorkspace}
                value={wsPhone}
                onChange={(event) => setWsPhone(event.target.value)}
              />
            </div>
            <Textarea
              label="نشانی دفتر"
              rows={2}
              disabled={!canEditWorkspace}
              value={wsAddress}
              onChange={(event) => setWsAddress(event.target.value)}
            />
            {canEditWorkspace ? (
              <div className="flex justify-end pt-2">
                <Button type="submit" icon={Save} disabled={savingWorkspace}>
                  {savingWorkspace ? "در حال ذخیره..." : "ذخیره تنظیمات دفتر"}
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted">
                فقط مالک یا اعضای دارای مجوز ویرایش فضای کاری می‌توانند این اطلاعات را تغییر دهند.
              </p>
            )}
          </form>
        </Card>
      ) : null}

      {tab === "profile" ? (
        <Card className="max-w-2xl p-5 sm:p-6">
          <CardHeader className="pb-5">
            <div className="flex items-center gap-3">
              <Avatar name={currentUser?.name || "کاربر"} size="lg" />
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle>{currentUser?.name}</CardTitle>
                  <TeamRoleBadge role={currentUser?.role} />
                </div>
                <CardDescription>{currentUser?.title}</CardDescription>
              </div>
            </div>
          </CardHeader>

          <div className="space-y-4">
            <Input label="نام و نام خانوادگی" disabled value={currentUser?.name || ""} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="ایمیل" type="email" dir="ltr" disabled value={currentUser?.email || ""} />
              <Input label="شماره موبایل" dir="ltr" disabled value={currentUser?.phone || ""} />
            </div>
            <p className="text-xs text-muted">
              ویرایش مستقیم اطلاعات حساب کاربری در نسخه بعدی اضافه خواهد شد.
            </p>
          </div>
        </Card>
      ) : null}

      {tab === "preferences" ? (
        <div className="max-w-2xl space-y-6">
          <Card className="space-y-6 p-5 sm:p-6">
            <CardHeader>
              <div>
                <CardTitle>ترجیحات کاری</CardTitle>
                <CardDescription>
                  این تنظیمات در پایگاه داده فضای کاری ذخیره می‌شوند.
                </CardDescription>
              </div>
            </CardHeader>

            <Select
              label="وضعیت پیش‌فرض هنگام ثبت ملک جدید"
              disabled={!canEditWorkspace || savingPrefs}
              value={defaultStatus}
              onChange={(event) => {
                const next = event.target.value;
                setDefaultStatus(next);
                handleSavePreference({ defaultPropertyStatus: next });
              }}
              options={PROPERTY_STATUS_OPTIONS.filter((option) =>
                ["active", "draft"].includes(option.value),
              ).map((option) => ({ value: option.value, label: option.label }))}
            />

            <Toggle
              label="نمایش نشان اعلان پیگیری‌های سررسیدشده"
              description="تعداد پیگیری‌های امروز و عقب‌افتاده در نوار بالایی نمایش داده می‌شود."
              checked={pushReminders}
              disabled={!canEditWorkspace || savingPrefs}
              onChange={(value) => {
                setPushReminders(value);
                handleSavePreference({ pushFollowUpReminders: value });
              }}
            />

            <Toggle
              label="نمایش کارت یادآور پیگیری‌ها در داشبورد"
              description="بخش پیگیری‌های فوری در صفحه داشبورد فعال بماند."
              checked={showDashboardFollowups}
              disabled={!canEditWorkspace || savingPrefs}
              onChange={(value) => {
                setShowDashboardFollowups(value);
                handleSavePreference({ showDashboardFollowUps: value });
              }}
            />
          </Card>
        </div>
      ) : null}
    </div>
  );
}
