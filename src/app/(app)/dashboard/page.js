"use client";

import Link from "next/link";
import {
  Activity,
  ArrowUpLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Plus,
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
import { FollowupPriorityBadge } from "@/components/ui/status-badge";
import { FOLLOWUP_TYPE_META } from "@/data/constants";
import {
  FOLLOWUP_BUCKET_META,
  getFollowupBucket,
  getFollowupBuckets,
  getFollowupCounts,
  getFollowupDueLabel,
} from "@/lib/followups";
import { faNumber, formatRelativeTime } from "@/lib/format";
import { getTopPropertyMatches } from "@/lib/matching";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

export default function DashboardPage() {
  const {
    currentUser,
    workspace,
    properties,
    customers,
    followups,
    activities,
    team,
    completeFollowUp,
    snoozeFollowUp,
  } = useAppState();
  const { toast } = useToast();

  const activeProperties = properties.filter((item) => item.status === "active");
  const activeCustomers = customers.filter((item) => item.status !== "closed");
  const followupCounts = getFollowupCounts(followups);
  const followupBuckets = getFollowupBuckets(followups);

  const urgentFollowups = [...followupBuckets.overdue, ...followupBuckets.today].slice(0, 4);
  const displayFollowups = urgentFollowups.length
    ? urgentFollowups
    : followupBuckets.upcoming.slice(0, 4);

  const highMatchCount = activeCustomers.reduce((count, customer) => {
    const top = getTopPropertyMatches(properties, customer, { activeOnly: true, limit: 3 });
    return count + top.filter((entry) => entry.match.score >= 70).length;
  }, 0);

  const recentProperties = [...properties]
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 3);

  const recentActivities = (activities || []).slice(0, 6);

  const stats = [
    {
      label: "فایل‌های فعال",
      value: faNumber(activeProperties.length),
      hint: `از مجموع ${faNumber(properties.length)} فایل ثبت‌شده`,
      icon: Building2,
      href: "/properties",
      tone: "bg-navy-50 text-navy-800",
    },
    {
      label: "مشتریان در جریان",
      value: faNumber(activeCustomers.length),
      hint: `از ${faNumber(customers.length)} پرونده مشتری`,
      icon: UsersRound,
      href: "/customers",
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "پیگیری‌های نیازمند اقدام",
      value: faNumber(followupCounts.overdue + followupCounts.today),
      hint:
        followupCounts.overdue > 0
          ? `${faNumber(followupCounts.overdue)} مورد عقب‌افتاده`
          : "همه پیگیری‌ها به‌موقع هستند",
      icon: CalendarClock,
      href: "/follow-ups",
      tone:
        followupCounts.overdue > 0
          ? "bg-danger-soft text-danger"
          : "bg-success-soft text-success",
    },
    {
      label: "تطبیق‌های هوشمند (۷۰٪+)",
      value: faNumber(highMatchCount),
      hint: "گزینه پیشنهادی آماده ارسال",
      icon: Target,
      href: "/matching",
      tone: "bg-info-soft text-info",
    },
  ];

  function handleComplete(followup) {
    if (completeFollowUp(followup.id)) {
      toast({
        title: "پیگیری انجام شد",
        description: `«${followup.title}» در فهرست انجام‌شده‌ها ثبت شد.`,
        tone: "success",
      });
    }
  }

  function handleSnooze(followup) {
    if (snoozeFollowUp(followup.id, 2)) {
      toast({
        title: "پیگیری به تعویق افتاد",
        description: "موعد این پیگیری ۲ روز دیگر تنظیم شد.",
        tone: "info",
      });
    }
  }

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
            <Button href="/properties/new" icon={Plus}>
              ثبت ملک جدید
            </Button>
          </>
        }
      />

      <section aria-label="آمار کلی" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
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
                const customer = customers.find((item) => item.id === followup.customerId);
                const property = properties.find((item) => item.id === followup.propertyId);
                const bucket = getFollowupBucket(followup);
                const bucketMeta = FOLLOWUP_BUCKET_META[bucket];
                const typeMeta = FOLLOWUP_TYPE_META[followup.type];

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
                        {customer ? (
                          <Link
                            href={`/customers/${customer.id}`}
                            className="font-medium text-ink-soft hover:text-navy-800 hover:underline"
                          >
                            {customer.name}
                          </Link>
                        ) : null}
                        {property ? (
                          <Link
                            href={`/properties/${property.id}`}
                            className="truncate hover:text-navy-800 hover:underline"
                          >
                            {property.title}
                          </Link>
                        ) : null}
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="size-3.5" aria-hidden="true" />
                          {getFollowupDueLabel(followup)}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleSnooze(followup)}
                      >
                        ۲ روز بعد
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        icon={CheckCircle2}
                        onClick={() => handleComplete(followup)}
                      >
                        انجام شد
                      </Button>
                    </div>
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

        <Card className="p-5 sm:p-6 xl:col-span-5">
          <CardHeader className="pb-4">
            <div>
              <CardTitle>آخرین فعالیت‌ها</CardTitle>
              <CardDescription>تغییرات اخیر فایل‌ها، مشتریان و پیگیری‌ها</CardDescription>
            </div>
            <span className="inline-flex size-9 items-center justify-center rounded-xl bg-ivory-50 text-navy-700">
              <Activity className="size-4" aria-hidden="true" />
            </span>
          </CardHeader>

          {recentActivities.length ? (
            <ol className="space-y-4">
              {recentActivities.map((activity) => {
                const actor = team.find((member) => member.id === activity.actorId);
                return (
                  <li key={activity.id} className="flex items-start gap-3">
                    <Avatar name={actor?.name || "سیستم"} size="sm" className="mt-0.5" />
                    <div className="min-w-0 flex-1 border-b border-line pb-3 last:border-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-ink">{activity.title}</p>
                        <span className="shrink-0 text-[11px] text-muted">
                          {formatRelativeTime(activity.at)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-6 text-muted">
                        {activity.description}
                      </p>
                    </div>
                  </li>
                );
              })}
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

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {recentProperties.map((property) => (
            <PropertyCard key={property.id} property={property} />
          ))}
        </div>
      </section>
    </div>
  );
}
