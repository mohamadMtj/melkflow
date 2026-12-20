"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock3,
  DatabaseZap,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  UsersRound,
  XCircle,
} from "lucide-react";
import {
  BasisTag,
  NextActionBox,
  OverviewKpiCard,
  ReasonList,
} from "@/components/intelligence/insight-components";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/form";
import { PageLoading } from "@/components/ui/loading-state";
import { Tabs } from "@/components/ui/tabs";
import { DEAL_TYPES } from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { faNumber, formatJalaliDateTime, formatPercent } from "@/lib/format";
import {
  INSUFFICIENT_DATA_MESSAGE,
  OPPORTUNITY_TYPE_META,
} from "@/lib/intelligence/constants";

const PERIOD_OPTIONS = [
  { value: "7", label: "۷ روز اخیر" },
  { value: "14", label: "۱۴ روز اخیر" },
  { value: "30", label: "۳۰ روز اخیر" },
  { value: "60", label: "۶۰ روز اخیر" },
  { value: "90", label: "۹۰ روز اخیر" },
];

const PRIORITY_OPTIONS = [
  { value: "all", label: "همه اولویت‌ها" },
  { value: "critical", label: "بحرانی" },
  { value: "high", label: "بالا" },
  { value: "medium", label: "متوسط" },
  { value: "low", label: "کم" },
];

export default function IntelligencePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(null);

  const [activeTab, setActiveTab] = useState("overview");
  const [periodDays, setPeriodDays] = useState("30");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [agentFilter, setAgentFilter] = useState("");
  const [opportunityTypeFilter, setOpportunityTypeFilter] = useState("all");

  const loadIntelligence = useCallback(async () => {
    setLoading(true);
    setErrorState(null);
    const params = new URLSearchParams();
    params.set("days", periodDays);
    params.set("priority", priorityFilter);
    if (agentFilter) params.set("agentId", agentFilter);
    params.set("limit", "30");

    const res = await apiFetch(`/api/intelligence?${params.toString()}`);
    if (!res.ok) {
      setErrorState({ status: res.status, message: res.message });
      setData(null);
    } else {
      setData(res.data);
    }
    setLoading(false);
  }, [agentFilter, periodDays, priorityFilter]);

  useEffect(() => {
    queueMicrotask(() => {
      loadIntelligence();
    });
  }, [loadIntelligence]);

  const capabilities = data?.meta?.capabilities || {};
  const overview = data?.overview || {};
  const priorityCustomers = useMemo(() => data?.priorityCustomers || [], [data]);
  const matchingOpportunities = useMemo(() => data?.matchingOpportunities || [], [data]);
  const followupAlerts = useMemo(() => data?.followupAlerts || [], [data]);
  const staleProperties = useMemo(() => data?.staleProperties || [], [data]);
  const salesOpportunities = useMemo(() => data?.salesOpportunities || [], [data]);
  const dataQualityWarnings = useMemo(() => data?.dataQualityWarnings || [], [data]);

  const filteredOpportunities = useMemo(() => {
    if (opportunityTypeFilter === "all") return salesOpportunities;
    return salesOpportunities.filter((o) => o.type === opportunityTypeFilter);
  }, [opportunityTypeFilter, salesOpportunities]);

  const tabs = useMemo(
    () => [
      { value: "overview", label: "خلاصه", icon: Sparkles },
      ...(capabilities.customers
        ? [
            {
              value: "customers",
              label: "مشتریان دارای اولویت",
              icon: UsersRound,
              count: priorityCustomers.filter((c) => c.hasSufficientData).length || undefined,
            },
          ]
        : []),
      ...(capabilities.matching
        ? [
            {
              value: "matching",
              label: "تطبیق‌ها",
              icon: Target,
              count: matchingOpportunities.length || undefined,
            },
          ]
        : []),
      ...(capabilities.followups || capabilities.customers
        ? [
            {
              value: "followups",
              label: "هشدار پیگیری",
              icon: CalendarClock,
              count: followupAlerts.length || undefined,
            },
          ]
        : []),
      ...(capabilities.properties
        ? [
            {
              value: "stale",
              label: "فایل‌های راکد",
              icon: Clock3,
              count: staleProperties.length || undefined,
            },
          ]
        : []),
      {
        value: "opportunities",
        label: "فرصت‌های فروش",
        icon: TrendingUp,
        count: salesOpportunities.length || undefined,
      },
      {
        value: "quality",
        label: "کیفیت داده",
        icon: DatabaseZap,
        count: dataQualityWarnings.length || undefined,
      },
    ],
    [
      capabilities.customers,
      capabilities.followups,
      capabilities.matching,
      capabilities.properties,
      dataQualityWarnings.length,
      followupAlerts.length,
      matchingOpportunities.length,
      priorityCustomers,
      salesOpportunities.length,
      staleProperties.length,
    ],
  );

  if (errorState?.status === 403) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="دسترسی به هوش ملک‌فلو مجاز نیست"
        description={errorState.message}
        action={
          <Button href="/dashboard" variant="secondary">
            بازگشت به داشبورد
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="تحلیل قانون‌محور و شفاف (بدون API هوش مصنوعی)"
        title="هوش ملک‌فلو"
        description="اولویت‌بندی مشتریان، تطبیق‌های قابل توضیح، هشدار پیگیری‌ها، فایل‌های راکد و خطاهای احتمالی داده بر اساس رکوردهای واقعی شما."
        actions={
          <Button variant="secondary" icon={RefreshCw} onClick={loadIntelligence} disabled={loading}>
            به‌روزرسانی تحلیل
          </Button>
        }
      />

      <Card className="p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            aria-label="بازه زمانی تحلیل"
            value={periodDays}
            onChange={(e) => setPeriodDays(e.target.value)}
            options={PERIOD_OPTIONS}
          />
          <Select
            aria-label="فیلتر اولویت"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            options={PRIORITY_OPTIONS}
          />
          {data?.meta?.canFilterAgents && (data?.agents || []).length > 0 ? (
            <Select
              aria-label="فیلتر مشاور"
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value)}
              options={[
                { value: "", label: "همه مشاوران" },
                ...data.agents.map((a) => ({ value: a.id, label: a.name })),
              ]}
            />
          ) : null}
          <div className="flex items-center text-[11px] text-muted sm:justify-end">
            {data?.meta?.generatedAt
              ? `آخرین محاسبه: ${formatJalaliDateTime(data.meta.generatedAt)}`
              : "تحلیل زنده از PostgreSQL"}
          </div>
        </div>
      </Card>

      {loading ? (
        <PageLoading label="در حال محاسبه تحلیل‌های هوشمند در محدوده دسترسی شما..." />
      ) : errorState ? (
        <EmptyState
          icon={AlertCircle}
          title="دریافت تحلیل‌های هوشمند ممکن نشد"
          description={errorState.message}
          action={
            <Button variant="secondary" icon={RefreshCw} onClick={loadIntelligence}>
              تلاش مجدد
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <OverviewKpiCard
              label="مشتریان اولویت‌دار"
              value={overview.priorityCustomersHigh}
              hint="اولویت بحرانی یا بالا"
              icon={UsersRound}
              tone="danger"
              restricted={!capabilities.customers}
              onClick={() => setActiveTab("customers")}
            />
            <OverviewKpiCard
              label="فرصت‌های تطبیق"
              value={overview.matchingOpportunities}
              hint="بر اساس معیارهای ثبت‌شده"
              icon={Target}
              tone="info"
              restricted={!capabilities.matching}
              onClick={() => setActiveTab("matching")}
            />
            <OverviewKpiCard
              label="پیگیری عقب‌افتاده"
              value={overview.overdueFollowups}
              hint={`از ${faNumber(overview.followupAlertsTotal || 0)} هشدار پیگیری`}
              icon={CalendarClock}
              tone="warning"
              restricted={!capabilities.followups}
              onClick={() => setActiveTab("followups")}
            />
            <OverviewKpiCard
              label="فایل‌های راکد"
              value={overview.staleProperties}
              hint="فایل فعال نیازمند بررسی"
              icon={Clock3}
              tone="warning"
              restricted={!capabilities.properties}
              onClick={() => setActiveTab("stale")}
            />
            <OverviewKpiCard
              label="فرصت‌های فروش"
              value={overview.salesOpportunities}
              hint="فعال و در معرض ریسک"
              icon={TrendingUp}
              tone="success"
              onClick={() => setActiveTab("opportunities")}
            />
            <OverviewKpiCard
              label="هشدار کیفیت داده"
              value={overview.dataQualityWarnings}
              hint="فقط هشدار (بدون تغییر خودکار)"
              icon={DatabaseZap}
              tone="navy"
              onClick={() => setActiveTab("quality")}
            />
          </div>

          <Tabs
            tabs={tabs}
            value={activeTab}
            onChange={setActiveTab}
            variant="underline"
            ariaLabel="بخش‌های هوش ملک‌فلو"
          />

          {activeTab === "overview" ? (
            <div className="grid gap-6 lg:grid-cols-2">
              {capabilities.customers ? (
                <Card className="p-5 space-y-3">
                  <CardHeader className="pb-0">
                    <div className="flex w-full items-center justify-between gap-2">
                      <div>
                        <CardTitle>مشتریان نیازمند تماس بعدی</CardTitle>
                        <CardDescription>بالاترین امتیاز بر اساس سیگنال‌های واقعی</CardDescription>
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => setActiveTab("customers")}>
                        مشاهده همه
                      </Button>
                    </div>
                  </CardHeader>
                  {priorityCustomers.filter((c) => c.hasSufficientData).slice(0, 3).length ? (
                    <div className="space-y-2.5">
                      {priorityCustomers
                        .filter((c) => c.hasSufficientData)
                        .slice(0, 3)
                        .map((item) => (
                          <div
                            key={item.customerId}
                            className="rounded-2xl border border-line bg-ivory-25 p-3.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Link
                                href={item.href}
                                className="text-sm font-bold text-ink hover:text-navy-700 hover:underline"
                              >
                                {item.customerName}
                              </Link>
                              <div className="flex items-center gap-1.5">
                                <Badge tone={item.categoryMeta.tone}>
                                  {item.categoryMeta.label}
                                </Badge>
                                <Badge tone="navy">{faNumber(item.score)} امتیاز</Badge>
                              </div>
                            </div>
                            <p className="text-xs text-ink-soft">{item.suggestedAction}</p>
                          </div>
                        ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted">{INSUFFICIENT_DATA_MESSAGE}</p>
                  )}
                </Card>
              ) : null}

              <Card className="p-5 space-y-3">
                <CardHeader className="pb-0">
                  <div className="flex w-full items-center justify-between gap-2">
                    <div>
                      <CardTitle>فرصت‌های فروش در معرض ریسک</CardTitle>
                      <CardDescription>فقط موارد فعال (بدون معاملات نهایی‌شده)</CardDescription>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setActiveTab("opportunities")}>
                      مشاهده همه
                    </Button>
                  </div>
                </CardHeader>
                {salesOpportunities.slice(0, 3).length ? (
                  <div className="space-y-2.5">
                    {salesOpportunities.slice(0, 3).map((opp) => (
                      <div
                        key={opp.id}
                        className="rounded-2xl border border-line bg-ivory-25 p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link
                            href={opp.href}
                            className="text-sm font-bold text-ink hover:text-navy-700 hover:underline"
                          >
                            {opp.title}
                          </Link>
                          <Badge tone={opp.severityMeta.tone}>{opp.severityMeta.label}</Badge>
                        </div>
                        <p className="text-xs text-ink-soft">{opp.suggestedAction}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted">فرصت پرریسک فعالی در این بازه شناسایی نشد.</p>
                )}
              </Card>

              {capabilities.followups || capabilities.customers ? (
                <Card className="p-5 space-y-3">
                  <CardHeader className="pb-0">
                    <div className="flex w-full items-center justify-between gap-2">
                      <div>
                        <CardTitle>هشدارهای پیگیری فوری</CardTitle>
                        <CardDescription>عقب‌افتاده، امروز یا بدون تماس اخیر</CardDescription>
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => setActiveTab("followups")}>
                        مشاهده همه
                      </Button>
                    </div>
                  </CardHeader>
                  {followupAlerts.slice(0, 3).length ? (
                    <div className="space-y-2.5">
                      {followupAlerts.slice(0, 3).map((alert) => (
                        <div
                          key={alert.id}
                          className="rounded-2xl border border-line bg-ivory-25 p-3.5 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Link
                              href={alert.href}
                              className="text-sm font-bold text-ink hover:text-navy-700 hover:underline"
                            >
                              {alert.title}
                            </Link>
                            <Badge tone={alert.alertMeta.tone}>{alert.alertMeta.label}</Badge>
                          </div>
                          <p className="text-xs text-muted">{alert.reasons[0]}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted">هشدار پیگیری فوری وجود ندارد.</p>
                  )}
                </Card>
              ) : null}

              <Card className="p-5 space-y-3">
                <CardHeader className="pb-0">
                  <div className="flex w-full items-center justify-between gap-2">
                    <div>
                      <CardTitle>هشدارهای کیفیت داده</CardTitle>
                      <CardDescription>
                        بررسی دستی (هیچ رکوردی خودکار ادغام یا ویرایش نمی‌شود)
                      </CardDescription>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setActiveTab("quality")}>
                      مشاهده همه
                    </Button>
                  </div>
                </CardHeader>
                {dataQualityWarnings.slice(0, 3).length ? (
                  <div className="space-y-2.5">
                    {dataQualityWarnings.slice(0, 3).map((w) => (
                      <div
                        key={w.id}
                        className="rounded-2xl border border-line bg-ivory-25 p-3.5 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link
                            href={w.href}
                            className="text-sm font-bold text-ink hover:text-navy-700 hover:underline"
                          >
                            {w.title}
                          </Link>
                          <Badge tone={w.typeMeta.tone}>{w.typeMeta.label}</Badge>
                        </div>
                        <p className="text-xs text-muted">{w.detail}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted">هشدار کیفیت داده‌ای یافت نشد.</p>
                )}
              </Card>
            </div>
          ) : null}

          {activeTab === "customers" && capabilities.customers ? (
            priorityCustomers.length ? (
              <div className="space-y-4">
                {priorityCustomers.map((item) => (
                  <Card key={item.customerId} className="p-5 space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={item.categoryMeta.tone} dot>
                            {item.categoryMeta.label}
                          </Badge>
                          {item.hasSufficientData ? (
                            <Badge tone="navy">امتیاز: {faNumber(item.score)} از ۱۰۰</Badge>
                          ) : null}
                        </div>
                        <Link
                          href={item.href}
                          className="block text-base font-bold text-ink hover:text-navy-700 hover:underline"
                        >
                          {item.customerName}
                        </Link>
                      </div>
                      <Button
                        href={item.href}
                        size="sm"
                        variant="secondary"
                        iconEnd={ArrowUpLeft}
                      >
                        مشاهده پرونده
                      </Button>
                    </div>

                    {item.hasSufficientData ? (
                      <ReasonList
                        reasons={item.reasons}
                        title="دلایل این امتیاز اولویت:"
                      />
                    ) : (
                      <p className="rounded-xl bg-ivory-25 px-3.5 py-2.5 text-xs text-muted">
                        {INSUFFICIENT_DATA_MESSAGE}
                      </p>
                    )}

                    <NextActionBox text={item.suggestedAction} />
                  </Card>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={UsersRound}
                title="مشتری‌ای با این فیلتر پیدا نشد"
                description="بازه زمانی یا فیلتر اولویت را تغییر دهید."
              />
            )
          ) : null}

          {activeTab === "matching" && capabilities.matching ? (
            matchingOpportunities.length ? (
              <div className="space-y-4">
                {matchingOpportunities.map((pair) => (
                  <Card key={pair.id} className="p-5 space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={pair.levelMeta.tone}>
                            {formatPercent(pair.score)} · {pair.levelMeta.label}
                          </Badge>
                          <Badge tone="navy">{DEAL_TYPES[pair.propertyDealType]}</Badge>
                          <BasisTag basis="inferred" />
                          <span className="text-[11px] text-muted">
                            محاسبه‌شده فقط روی {faNumber(pair.specifiedCount)} معیار دارای مقدار
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <Link
                            href={pair.customerHref}
                            className="font-bold text-ink hover:text-navy-700 hover:underline"
                          >
                            {pair.customerName}
                          </Link>
                          <span className="text-muted">↔</span>
                          <Link
                            href={pair.propertyHref}
                            className="font-bold text-navy-800 hover:underline"
                          >
                            {pair.propertyCode ? `${pair.propertyCode} · ` : ""}
                            {pair.propertyTitle}
                          </Link>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button href={pair.customerHref} size="sm" variant="secondary">
                          پرونده مشتری
                        </Button>
                        <Button href={pair.propertyHref} size="sm" variant="ghost">
                          صفحه ملک
                        </Button>
                      </div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      {pair.matchedCriteria?.length ? (
                        <div className="rounded-xl border border-success-line bg-success-soft/50 p-3 text-xs space-y-1">
                          <p className="flex items-center gap-1 font-bold text-success">
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            معیارهای منطبق
                          </p>
                          <ul className="space-y-1 text-ink-soft">
                            {pair.matchedCriteria.map((c) => (
                              <li key={c.key}>{c.detail}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      {pair.conflictingCriteria?.length || pair.missingCriteria?.length ? (
                        <div className="rounded-xl border border-warning-line bg-warning-soft/50 p-3 text-xs space-y-1">
                          <p className="flex items-center gap-1 font-bold text-warning">
                            <XCircle className="size-3.5" aria-hidden="true" />
                            مغایرت‌ها یا اطلاعات ناقص ملک
                          </p>
                          <ul className="space-y-1 text-ink-soft">
                            {(pair.conflictingCriteria || []).map((c) => (
                              <li key={c.key}>{c.detail}</li>
                            ))}
                            {(pair.missingCriteria || []).map((c) => (
                              <li key={`miss-${c.key}`}>{c.detail}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>

                    {pair.unspecifiedCriteria?.length ? (
                      <p className="text-[11px] text-muted">
                        معیارهای تعیین‌نشده توسط مشتری (در امتیاز لحاظ نشده‌اند):{" "}
                        {pair.unspecifiedCriteria.map((c) => c.label).join("، ")}
                      </p>
                    ) : null}
                  </Card>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Target}
                title="تطابق جدیدی بر اساس معیارهای مشخص یافت نشد"
                description="برای تطبیق دقیق‌تر، نیازمندی‌های مشتریان (بودجه، منطقه، متراژ) را تکمیل کنید."
              />
            )
          ) : null}

          {activeTab === "followups" && (capabilities.followups || capabilities.customers) ? (
            followupAlerts.length ? (
              <div className="space-y-3.5">
                {followupAlerts.map((alert) => (
                  <Card key={alert.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={alert.alertMeta.tone} dot>
                            {alert.alertMeta.label}
                          </Badge>
                          <Badge tone={alert.severityMeta.tone}>
                            {alert.severityMeta.label}
                          </Badge>
                          <BasisTag basis={alert.basis} />
                        </div>
                        <p className="text-base font-bold text-ink">{alert.title}</p>
                        {alert.customerName ? (
                          <Link
                            href={alert.customerHref}
                            className="text-xs font-semibold text-navy-700 hover:underline"
                          >
                            مشتری: {alert.customerName}
                          </Link>
                        ) : null}
                      </div>
                      <Button href={alert.href} size="sm" variant="secondary" iconEnd={ArrowUpLeft}>
                        مدیریت
                      </Button>
                    </div>
                    <ReasonList reasons={alert.reasons} title="علت هشدار:" />
                    <NextActionBox text={alert.suggestedAction} />
                  </Card>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CalendarClock}
                title="هشدار پیگیری بازی وجود ندارد"
                description="در این بازه زمانی همه پیگیری‌ها در وضعیت مطلوب هستند."
              />
            )
          ) : null}

          {activeTab === "stale" && capabilities.properties ? (
            staleProperties.length ? (
              <div className="space-y-4">
                {staleProperties.map((prop) => (
                  <Card key={prop.propertyId} className="p-5 space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={prop.severityMeta.tone} dot>
                            {prop.severityMeta.label}
                          </Badge>
                          <Badge tone="navy">{DEAL_TYPES[prop.dealType]}</Badge>
                          <BasisTag basis={prop.basis} />
                          <span className="text-[11px] text-muted">
                            {faNumber(prop.daysSinceCreated)} روز از ثبت
                          </span>
                        </div>
                        <Link
                          href={prop.href}
                          className="block text-base font-bold text-ink hover:text-navy-700 hover:underline"
                        >
                          {prop.code ? `${prop.code} · ` : ""}
                          {prop.title}
                        </Link>
                        <p className="text-xs text-muted">
                          {prop.district} · استعلام ثبت‌شده: {faNumber(prop.inquiriesCount)}
                          {prop.matchCount !== null
                            ? ` · تطابق قوی مشتری در محدوده شما: ${faNumber(prop.matchCount)}`
                            : ""}
                        </p>
                      </div>
                      <Button href={prop.href} size="sm" variant="secondary" iconEnd={ArrowUpLeft}>
                        مشاهده فایل
                      </Button>
                    </div>
                    <ReasonList reasons={prop.reasons} title="شواهد و سیگنال‌ها:" />
                    <NextActionBox text={prop.suggestedAction} />
                  </Card>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Building2}
                title="فایل فعال راکدی شناسایی نشد"
                description="تمامی فایل‌های فعال در محدوده دسترسی شما به‌روز هستند یا اخیراً ثبت شده‌اند."
              />
            )
          ) : null}

          {activeTab === "opportunities" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setOpportunityTypeFilter("all")}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    opportunityTypeFilter === "all"
                      ? "border-navy-800 bg-navy-800 text-white"
                      : "border-line bg-white text-ink-soft hover:bg-ivory-50"
                  }`}
                >
                  همه ({faNumber(salesOpportunities.length)})
                </button>
                {Object.entries(OPPORTUNITY_TYPE_META).map(([key, meta]) => {
                  const count = salesOpportunities.filter((o) => o.type === key).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setOpportunityTypeFilter(key)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        opportunityTypeFilter === key
                          ? "border-navy-800 bg-navy-800 text-white"
                          : "border-line bg-white text-ink-soft hover:bg-ivory-50"
                      }`}
                    >
                      {meta.label} ({faNumber(count)})
                    </button>
                  );
                })}
              </div>

              {filteredOpportunities.length ? (
                <div className="space-y-3.5">
                  {filteredOpportunities.map((opp) => (
                    <Card key={opp.id} className="p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={opp.typeMeta.tone}>{opp.typeMeta.label}</Badge>
                            <Badge tone={opp.severityMeta.tone} dot>
                              {opp.severityMeta.label}
                            </Badge>
                            <BasisTag basis={opp.basis} />
                          </div>
                          <p className="text-base font-bold text-ink">{opp.title}</p>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                            {opp.customerName ? <span>مشتری: {opp.customerName}</span> : null}
                            {opp.propertyTitle ? <span>ملک: {opp.propertyTitle}</span> : null}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button href={opp.href} size="sm" variant="secondary">
                            بررسی
                          </Button>
                          {opp.secondaryHref ? (
                            <Button href={opp.secondaryHref} size="sm" variant="ghost">
                              صفحه ملک
                            </Button>
                          ) : null}
                        </div>
                      </div>
                      <ReasonList reasons={opp.reasons} title="دلایل تشخیص فرصت:" />
                      <NextActionBox text={opp.suggestedAction} />
                    </Card>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={TrendingUp}
                  title="فرصت در معرض ریسکی یافت نشد"
                  description="معاملات نهایی‌شده به‌عنوان فرصت فعال در نظر گرفته نمی‌شوند."
                />
              )}
            </div>
          ) : null}

          {activeTab === "quality" ? (
            dataQualityWarnings.length ? (
              <div className="space-y-3.5">
                <div className="flex items-start gap-2 rounded-2xl border border-navy-100 bg-navy-25 px-4 py-3 text-xs text-navy-900">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-navy-700" aria-hidden="true" />
                  <span>
                    این بخش صرفاً هشدارهای قابل بررسی را نمایش می‌دهد. هیچ رکوردی به‌صورت خودکار
                    ادغام، حذف یا ویرایش نمی‌شود.
                  </span>
                </div>
                {dataQualityWarnings.map((w) => (
                  <Card key={w.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={w.typeMeta.tone}>{w.typeMeta.label}</Badge>
                          <Badge tone={w.severityMeta.tone} dot>
                            {w.severityMeta.label}
                          </Badge>
                          <BasisTag basis={w.basis} />
                        </div>
                        <p className="text-base font-bold text-ink">{w.title}</p>
                        <p className="text-xs text-muted">{w.detail}</p>
                      </div>
                      <Button href={w.href} size="sm" variant="secondary" iconEnd={ArrowUpLeft}>
                        بررسی رکورد
                      </Button>
                    </div>
                    {w.relatedCustomers?.length > 1 ? (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-muted">پرونده‌های مرتبط:</span>
                        {w.relatedCustomers.map((rc) => (
                          <Link
                            key={rc.id}
                            href={`/customers/${rc.id}`}
                            className="rounded-full border border-line bg-white px-2.5 py-0.5 font-semibold text-navy-800 hover:underline"
                          >
                            {rc.name}
                          </Link>
                        ))}
                      </div>
                    ) : null}
                    <ReasonList reasons={w.reasons} title="توضیح هشدار:" />
                    <NextActionBox text={w.suggestedAction} />
                  </Card>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={DatabaseZap}
                title="هشدار کیفیت داده‌ای یافت نشد"
                description="رکوردهای قابل‌مشاهده در محدوده دسترسی شما کامل و سازگار هستند."
              />
            )
          ) : null}
        </>
      )}
    </div>
  );
}
