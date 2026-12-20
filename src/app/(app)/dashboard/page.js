"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowUpLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  UsersRound,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PropertyCard } from "@/components/properties/property-card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoading } from "@/components/ui/loading-state";
import { FollowupPriorityBadge } from "@/components/ui/status-badge";
import { FOLLOWUP_TYPE_META } from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { addDaysToToday } from "@/lib/dates";
import {
  FOLLOWUP_BUCKET_META,
  getFollowupBucket,
  getFollowupDueLabel,
} from "@/lib/followups";
import { faNumber, formatRelativeTime } from "@/lib/format";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

export default function DashboardPage() {
  const { currentUser, workspace, preferences, hasPerm, refreshFollowupSummary } = useAppState();
  const { toast } = useToast();

  const canCreateProperty = hasPerm("properties.create");
  const canEditFollowup = hasPerm("followups.edit");

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [busyFollowupId, setBusyFollowupId] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    const res = await apiFetch("/api/dashboard");
    if (!res.ok) {
      setErrorMessage(res.message);
      setDashboard(null);
    } else {
      setDashboard(res.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      loadDashboard();
    });
  }, [loadDashboard]);

  async function handleComplete(followup) {
    if (busyFollowupId) return;
    setBusyFollowupId(followup.id);
    try {
      const res = await apiFetch(`/api/follow-ups/${followup.id}`, {
        method: "PATCH",
        body: { status: "done" },
      });
      if (!res.ok) {
        toast({ title: "تکمیل پیگیری ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({
        title: "پیگیری انجام شد",
        description: `«${followup.title}» در فهرست انجام‌شده‌ها ثبت شد.`,
        tone: "success",
      });
      refreshFollowupSummary();
      loadDashboard();
    } finally {
      setBusyFollowupId(null);
    }
  }

  async function handleSnooze(followup) {
    if (busyFollowupId) return;
    setBusyFollowupId(followup.id);
    try {
      const res = await apiFetch(`/api/follow-ups/${followup.id}`, {
        method: "PATCH",
        body: { dueDate: addDaysToToday(2) },
      });
      if (!res.ok) {
        toast({ title: "تعویق پیگیری ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({
        title: "پیگیری به تعویق افتاد",
        description: "موعد این پیگیری ۲ روز دیگر تنظیم شد.",
        tone: "info",
      });
      refreshFollowupSummary();
      loadDashboard();
    } finally {
      setBusyFollowupId(null);
    }
  }

  if (loading) {
    return <PageLoading label="در حال دریافت خلاصه فضای کاری..." />;
  }

  if (errorMessage || !dashboard) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="دریافت اطلاعات داشبورد ممکن نشد"
        description={errorMessage || "خطایی در ارتباط با سرور رخ داد."}
        action={
          <Button variant="secondary" icon={RefreshCw} onClick={loadDashboard}>
            تلاش مجدد
          </Button>
        }
      />
    );
  }

  const { stats, displayFollowups, recentProperties, activities } = dashboard;

  const statCards = [
    {
      label: "فایل‌های فعال",
      value: faNumber(stats.activeProperties),
      hint: `از مجموع ${faNumber(stats.totalProperties)} فایل ثبت‌شده`,
      icon: Building2,
      href: "/properties",
      tone: "bg-navy-50 text-navy-800",
    },
    {
      label: "مشتریان در جریان",
      value: faNumber(stats.activeCustomers),
      hint: `از ${faNumber(stats.totalCustomers)} پرونده مشتری`,
      icon: UsersRound,
      href: "/customers",
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "پیگیری‌های نیازمند اقدام",
      value: faNumber(stats.dueFollowups),
      hint:
        stats.overdueFollowups > 0
          ? `${faNumber(stats.overdueFollowups)} مورد عقب‌افتاده`
          : "همه پیگیری‌ها به‌موقع هستند",
      icon: CalendarClock,
      href: "/follow-ups",
      tone:
        stats.overdueFollowups > 0
          ? "bg-danger-soft text-danger"
          : "bg-success-soft text-success",
    },
    {
      label: "تطبیق‌های هوشمند (۷۰٪+)",
      value: faNumber(stats.highMatchCount),
      hint: "گزینه پیشنهادی آماده ارسال",
      icon: Target,
      href: "/matching",
      tone: "bg-info-soft text-info",
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={workspace?.name || "فضای کاری ملک‌فلو"}
        title={`سلام ${currentUser?.name?.split(" ")[0] || "همکار"}، روز بخیر`}
        description="خلاصه وضعیت فایل‌های ملکی، پیگیری‌های سررسیدشده و آخرین فعالیت‌های تیم در یک نگاه."
        actions={
          <>
            <Button href="/matching" variant="secondary" icon={Sparkles}>
              تطبیق هوشمند
            </Button>
            {canCreateProperty ? (
              <Button href="/properties/new" icon={Plus}>
                ثبت ملک جدید
              </Button>
            ) : null}
          </>
        }
      />

      <section aria-label="آمار کلی" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link key={stat.label} href={stat.href} className="group block">
              <Card className="h-full p-5 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-navy-200 group-hover:shadow-pop">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-muted">{stat.label}</p>
                    <p className="mt-2.5 text-3xl font-extrabold tracking-tight text-ink">
                      {stat.value}
                    </p>
                  </div>
                  <span
                    className={`inline-flex size-11 shrink-0 items-center justify-center rounded-2xl ${stat.tone}`}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
                  <span>{stat.hint}</span>
                  <ArrowUpLeft
                    className="size-3.5 text-navy-600 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </div>
              </Card>
            </Link>
          );
        })}
      </section>

      <div className="grid gap-6 xl:grid-cols-12">
        {preferences.showDashboardFollowUps ? (
          <Card className="p-5 sm:p-6 xl:col-span-7">
            <CardHeader className="pb-4">
              <div>
                <CardTitle>یادآور پیگیری‌ها</CardTitle>
                <CardDescription>
                  اولویت با پیگیری‌های عقب‌افتاده و امروز است تا هیچ فرصتی از دست نرود.
                </CardDescription>
              </div>
              <Button href="/follow-ups" variant="subtle" size="sm" iconEnd={ArrowUpLeft}>
                همه پیگیری‌ها
              </Button>
            </CardHeader>

            {displayFollowups.length ? (
              <div className="space-y-3">
                {displayFollowups.map((followup) => {
                  const bucket = getFollowupBucket(followup);
                  const bucketMeta = FOLLOWUP_BUCKET_META[bucket];
                  const typeMeta = FOLLOWUP_TYPE_META[followup.type];
                  const isBusy = busyFollowupId === followup.id;

                  return (
                    <div
                      key={followup.id}
                      className="flex flex-col gap-3 rounded-2xl border border-line bg-ivory-25/70 p-4 transition-colors hover:border-line-strong sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={bucketMeta.tone} dot>
                            {bucketMeta.label}
                          </Badge>
                          <FollowupPriorityBadge priority={followup.priority} />
                          {typeMeta ? (
                            <span className="text-[11px] font-medium text-muted">
                              {typeMeta.label}
                            </span>
                          ) : null}
                        </div>
                        <p className="truncate text-sm font-bold text-ink">{followup.title}</p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                          {followup.customer ? (
                            <Link
                              href={`/customers/${followup.customer.id}`}
                              className="font-medium text-ink-soft hover:text-navy-800 hover:underline"
                            >
                              {followup.customer.name}
                            </Link>
                          ) : null}
                          {followup.property ? (
                            <Link
                              href={`/properties/${followup.property.id}`}
                              className="truncate hover:text-navy-800 hover:underline"
                            >
                              {followup.property.title}
                            </Link>
                          ) : null}
                          <span className="inline-flex items-center gap-1">
                            <Clock3 className="size-3.5" aria-hidden="true" />
                            {getFollowupDueLabel(followup)}
                          </span>
                        </div>
                      </div>

                      {canEditFollowup ? (
                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() => handleSnooze(followup)}
                          >
                            ۲ روز بعد
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            icon={CheckCircle2}
                            disabled={isBusy}
                            onClick={() => handleComplete(followup)}
                          >
                            انجام شد
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={CheckCircle2}
                title="پیگیری سررسیدشده‌ای ندارید"
                description="همه پیگیری‌های شما انجام شده است. می‌توانید از بخش پیگیری‌ها یادآور جدید ثبت کنید."
                action={
                  <Button href="/follow-ups" variant="secondary" size="sm">
                    مدیریت پیگیری‌ها
                  </Button>
                }
              />
            )}
          </Card>
        ) : null}

        <Card
          className={`p-5 sm:p-6 ${
            preferences.showDashboardFollowUps ? "xl:col-span-5" : "xl:col-span-12"
          }`}
        >
          <CardHeader className="pb-4">
            <div>
              <CardTitle>آخرین فعالیت‌ها</CardTitle>
              <CardDescription>تغییرات اخیر فایل‌ها، مشتریان و پیگیری‌ها</CardDescription>
            </div>
            <span className="inline-flex size-9 items-center justify-center rounded-xl bg-ivory-50 text-navy-700">
              <Activity className="size-4" aria-hidden="true" />
            </span>
          </CardHeader>

          {activities.length ? (
            <ol className="space-y-4">
              {activities.map((activity) => (
                <li key={activity.id} className="flex items-start gap-3">
                  <Avatar name={activity.actorName || "سیستم"} size="sm" className="mt-0.5" />
                  <div className="min-w-0 flex-1 border-b border-line pb-3 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold text-ink">{activity.title}</p>
                      <span className="shrink-0 text-[11px] text-muted">
                        {formatRelativeTime(activity.at)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-6 text-muted">{activity.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState
              icon={Activity}
              title="هنوز فعالیتی ثبت نشده است"
              description="با ثبت ملک، مشتری یا پیگیری، گزارش فعالیت‌ها در اینجا نمایش داده می‌شود."
            />
          )}
        </Card>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink">جدیدترین فایل‌های ملکی</h2>
            <p className="mt-0.5 text-xs text-muted">
              آخرین فایل‌های ثبت‌شده یا به‌روزرسانی‌شده در فضای کاری
            </p>
          </div>
          <Button href="/properties" variant="secondary" size="sm" iconEnd={ArrowUpLeft}>
            مشاهده همه فایل‌ها
          </Button>
        </div>

        {recentProperties.length ? (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {recentProperties.map((property) => (
              <PropertyCard key={property.id} property={property} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Building2}
            title="هنوز فایل ملکی ثبت نشده است"
            description="با ثبت اولین فایل، آن را اینجا و در فهرست فایل‌ها مشاهده کنید."
            action={
              canCreateProperty ? (
                <Button href="/properties/new" icon={Plus}>
                  ثبت اولین ملک
                </Button>
              ) : null
            }
          />
        )}
      </section>
    </div>
  );
}
