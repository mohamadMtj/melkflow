"use client";

import { useState } from "react";
import { Building2, RotateCcw, Save, SlidersHorizontal, UserRound } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea, Toggle } from "@/components/ui/form";
import { TeamRoleBadge } from "@/components/ui/status-badge";
import { Tabs } from "@/components/ui/tabs";
import { PROPERTY_STATUS_OPTIONS } from "@/data/constants";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

const SETTINGS_TABS = [
  { value: "workspace", label: "فضای کاری", icon: Building2 },
  { value: "profile", label: "پروفایل من", icon: UserRound },
  { value: "preferences", label: "ترجیحات برنامه", icon: SlidersHorizontal },
];

export function SettingsView({ initialTab = "workspace" }) {
  const {
    workspace,
    currentUser,
    preferences,
    updateWorkspace,
    updateProfile,
    updatePreferences,
    resetDemo,
  } = useAppState();
  const { toast } = useToast();

  const [prevInitialTab, setPrevInitialTab] = useState(initialTab);
  const [tab, setTab] = useState(initialTab);

  if (prevInitialTab !== initialTab) {
    setPrevInitialTab(initialTab);
    setTab(initialTab);
  }

  const [wsName, setWsName] = useState(workspace?.name || "");
  const [wsCity, setWsCity] = useState(workspace?.city || "");
  const [wsPhone, setWsPhone] = useState(workspace?.phone || "");
  const [wsAddress, setWsAddress] = useState(workspace?.address || "");

  const [profileName, setProfileName] = useState(currentUser?.name || "");
  const [profileEmail, setProfileEmail] = useState(currentUser?.email || "");
  const [profilePhone, setProfilePhone] = useState(currentUser?.phone || "");

  function handleSaveWorkspace(event) {
    event.preventDefault();
    updateWorkspace({
      name: wsName.trim(),
      city: wsCity.trim(),
      phone: wsPhone.trim(),
      address: wsAddress.trim(),
    });
    toast({
      title: "تنظیمات فضای کاری ذخیره شد",
      tone: "success",
    });
  }

  function handleSaveProfile(event) {
    event.preventDefault();
    updateProfile({
      name: profileName.trim(),
      email: profileEmail.trim(),
      phone: profilePhone.trim(),
    });
    toast({
      title: "اطلاعات پروفایل به‌روزرسانی شد",
      tone: "success",
    });
  }

  function handleResetDemo() {
    resetDemo();
    toast({
      title: "داده‌های نمایشی بازنشانی شد",
      description: "همه فایل‌ها، مشتریان و پیگیری‌ها به حالت اولیه بازگشتند.",
      tone: "info",
    });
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
              value={wsName}
              onChange={(event) => setWsName(event.target.value)}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="شهر"
                value={wsCity}
                onChange={(event) => setWsCity(event.target.value)}
              />
              <Input
                label="تلفن دفتر"
                dir="ltr"
                value={wsPhone}
                onChange={(event) => setWsPhone(event.target.value)}
              />
            </div>
            <Textarea
              label="نشانی دفتر"
              rows={2}
              value={wsAddress}
              onChange={(event) => setWsAddress(event.target.value)}
            />
            <div className="flex justify-end pt-2">
              <Button type="submit" icon={Save}>
                ذخیره تنظیمات دفتر
              </Button>
            </div>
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

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <Input
              label="نام و نام خانوادگی"
              required
              value={profileName}
              onChange={(event) => setProfileName(event.target.value)}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="ایمیل"
                type="email"
                dir="ltr"
                value={profileEmail}
                onChange={(event) => setProfileEmail(event.target.value)}
              />
              <Input
                label="شماره موبایل"
                dir="ltr"
                value={profilePhone}
                onChange={(event) => setProfilePhone(event.target.value)}
              />
            </div>
            <div className="flex justify-end pt-2">
              <Button type="submit" icon={Save}>
                ذخیره پروفایل
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {tab === "preferences" ? (
        <div className="max-w-2xl space-y-6">
          <Card className="space-y-6 p-5 sm:p-6">
            <CardHeader>
              <div>
                <CardTitle>ترجیحات کاری</CardTitle>
                <CardDescription>تنظیم رفتار اعلان‌ها و ثبت فایل‌های جدید</CardDescription>
              </div>
            </CardHeader>

            <Toggle
              label="نمایش یادآور پیگیری‌ها در نوار بالا"
              description="تعداد پیگیری‌های سررسیدشده روی آیکون زنگ نمایش داده شود."
              checked={Boolean(preferences?.pushFollowUpReminders)}
              onChange={(checked) => {
                updatePreferences({ pushFollowUpReminders: checked });
                toast({ title: "ترجیحات ذخیره شد", tone: "success" });
              }}
            />

            <Toggle
              label="نمایش پیگیری‌های امروز در داشبورد"
              description="کارت یادآور پیگیری‌ها در صفحه اصلی داشبورد فعال باشد."
              checked={Boolean(preferences?.showDashboardFollowUps)}
              onChange={(checked) => {
                updatePreferences({ showDashboardFollowUps: checked });
                toast({ title: "ترجیحات ذخیره شد", tone: "success" });
              }}
            />

            <div className="border-t border-line pt-4">
              <Select
                label="وضعیت پیش‌فرض فایل‌های جدید"
                value={preferences?.defaultPropertyStatus || "active"}
                onChange={(event) => {
                  updatePreferences({ defaultPropertyStatus: event.target.value });
                  toast({ title: "وضعیت پیش‌فرض ذخیره شد", tone: "success" });
                }}
                options={PROPERTY_STATUS_OPTIONS.map((o) => ({
                  value: o.value,
                  label: o.label,
                }))}
                wrapperClassName="max-w-xs"
              />
            </div>
          </Card>

          <Card className="border-danger-line bg-danger-soft/30 p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-ink">بازنشانی داده‌های نسخه نمایشی</h3>
                <p className="mt-1 text-xs leading-6 text-muted">
                  تغییرات ذخیره‌شده در مرورگر پاک شده و داده‌های نمونه اولیه بارگذاری می‌شوند.
                </p>
              </div>
              <Button variant="secondary" icon={RotateCcw} onClick={handleResetDemo}>
                بازنشانی داده‌ها
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
