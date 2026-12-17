"use client";

import { use, useState } from "react";
import Link from "next/link";
import {
  ArrowUpLeft,
  CalendarClock,
  Check,
  MapPin,
  MessageSquarePlus,
  Phone,
  Sparkles,
  Target,
  UsersRound,
} from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  CustomerPriorityBadge,
  CustomerStatusBadge,
  PropertyStatusBadge,
} from "@/components/ui/status-badge";
import {
  DEAL_TYPES,
  FOLLOWUP_TYPE_OPTIONS,
  INTERACTION_TYPE_META,
  PROPERTY_TYPES,
} from "@/data/constants";
import { addDaysToToday } from "@/lib/dates";
import {
  faNumber,
  formatJalaliDateTime,
  formatLocations,
  formatPercent,
  formatPhone,
  formatRelativeTime,
  getPropertyPriceLines,
  getRequirementBudgetLabel,
} from "@/lib/format";
import { getTopPropertyMatches } from "@/lib/matching";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

const INTERACTION_OPTIONS = Object.entries(INTERACTION_TYPE_META).map(([value, meta]) => ({
  value,
  label: meta.label,
}));

export default function CustomerDetailPage({ params }) {
  const { id } = use(params);
  const {
    customers,
    properties,
    team,
    addInteraction,
    proposeProperty,
    addFollowUp,
  } = useAppState();
  const { toast } = useToast();

  const [interactionType, setInteractionType] = useState("call");
  const [interactionTitle, setInteractionTitle] = useState("");
  const [interactionNote, setInteractionNote] = useState("");
  const [followupModalOpen, setFollowupModalOpen] = useState(false);
  const [followupTitle, setFollowupTitle] = useState("");
  const [followupDueDate, setFollowupDueDate] = useState(() => addDaysToToday(1));
  const [followupType, setFollowupType] = useState("call");

  const customer = customers.find((item) => item.id === id);

  if (!customer) {
    return (
      <EmptyState
        icon={UsersRound}
        title="پرونده مشتری پیدا نشد"
        description="ممکن است این مشتری حذف شده باشد یا شناسه آن نادرست باشد."
        action={
          <Button href="/customers" variant="secondary">
            بازگشت به فهرست مشتریان
          </Button>
        }
      />
    );
  }

  const agent = team.find((member) => member.id === customer.agentId);
  const topMatches = getTopPropertyMatches(properties, customer, {
    activeOnly: true,
    limit: 4,
  });

  function handleAddInteraction(event) {
    event.preventDefault();
    if (!interactionTitle.trim()) return;
    addInteraction(customer.id, {
      type: interactionType,
      title: interactionTitle.trim(),
      note: interactionNote.trim(),
    });
    setInteractionTitle("");
    setInteractionNote("");
    toast({
      title: "تعامل ثبت شد",
      description: "گزارش جدید به تاریخچه تعاملات مشتری اضافه شد.",
      tone: "success",
    });
  }

  function handlePropose(property) {
    const result = proposeProperty(customer.id, property.id);
    if (result.ok) {
      toast({
        title: "فایل پیشنهاد شد",
        description: `«${property.title}» در تاریخچه تعاملات ثبت شد.`,
        tone: "success",
      });
    } else if (result.reason === "already_proposed") {
      toast({
        title: "قبلاً پیشنهاد شده است",
        description: "این فایل پیش‌تر به این مشتری پیشنهاد شده بود.",
        tone: "info",
      });
    }
  }

  function handleAddFollowup(event) {
    event.preventDefault();
    if (!followupTitle.trim()) return;
    addFollowUp({
      title: followupTitle.trim(),
      customerId: customer.id,
      dueDate: followupDueDate,
      type: followupType,
      priority: customer.priority || "medium",
    });
    setFollowupModalOpen(false);
    setFollowupTitle("");
    toast({
      title: "پیگیری ثبت شد",
      description: "یادآور جدید به فهرست پیگیری‌ها اضافه شد.",
      tone: "success",
    });
  }

  return (
    <div className="space-y-7">
      <div className="space-y-3">
        <Breadcrumbs
          items={[
            { label: "داشبورد", href: "/dashboard" },
            { label: "مشتریان", href: "/customers" },
            { label: customer.name },
          ]}
        />

        <PageHeader
          title={customer.name}
          meta={
            <>
              <CustomerStatusBadge status={customer.status} />
              <CustomerPriorityBadge priority={customer.priority} />
              <span className="inline-flex items-center gap-1 text-xs text-muted" dir="ltr">
                <Phone className="size-3.5" aria-hidden="true" />
                {formatPhone(customer.phone)}
              </span>
              {customer.source ? (
                <span className="text-xs text-muted">منبع: {customer.source}</span>
              ) : null}
            </>
          }
          actions={
            <>
              <Button
                variant="secondary"
                icon={CalendarClock}
                onClick={() => setFollowupModalOpen(true)}
              >
                ثبت پیگیری
              </Button>
              <Button href="/matching" icon={Target}>
                تطبیق هوشمند
              </Button>
            </>
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-5">
          <Card className="p-5 sm:p-6">
            <CardHeader className="pb-4">
              <div>
                <CardTitle>نیازها و معیارهای جستجو</CardTitle>
                <CardDescription>الگوی انتخاب فایل برای این مشتری</CardDescription>
              </div>
            </CardHeader>

            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                <dt className="text-muted">نوع معامله و ملک</dt>
                <dd className="font-bold text-ink">
                  {DEAL_TYPES[customer.requirements?.dealType]} ·{" "}
                  {PROPERTY_TYPES[customer.requirements?.propertyType]}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                <dt className="text-muted">بودجه</dt>
                <dd className="font-bold text-ink">
                  {getRequirementBudgetLabel(customer.requirements, { compact: false })}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                <dt className="flex items-center gap-1 text-muted">
                  <MapPin className="size-3.5" aria-hidden="true" />
                  مناطق مورد نظر
                </dt>
                <dd className="font-semibold text-ink-soft">
                  {formatLocations(customer.requirements?.locations, { max: 4 })}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                <dt className="text-muted">حداقل متراژ / اتاق</dt>
                <dd className="font-semibold text-ink-soft">
                  {customer.requirements?.minArea
                    ? `${faNumber(customer.requirements.minArea)} متر`
                    : "نامشخص"}{" "}
                  ·{" "}
                  {customer.requirements?.minBedrooms
                    ? `${faNumber(customer.requirements.minBedrooms)}+ خواب`
                    : "بدون محدودیت"}
                </dd>
              </div>
              {customer.requirements?.mustHave?.length ? (
                <div className="pt-1">
                  <dt className="mb-2 text-xs text-muted">امکانات ضروری</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {customer.requirements.mustHave.map((feature) => (
                      <Badge key={feature} tone="neutral">
                        <Check className="size-3 text-success" aria-hidden="true" />
                        {feature}
                      </Badge>
                    ))}
                  </dd>
                </div>
              ) : null}
              {customer.requirements?.note ? (
                <div className="rounded-2xl border border-line bg-ivory-25 p-3.5 text-xs leading-6 text-ink-soft">
                  {customer.requirements.note}
                </div>
              ) : null}
            </dl>
          </Card>

          <Card className="p-5 sm:p-6">
            <CardHeader className="pb-4">
              <div>
                <CardTitle>ثبت تعامل جدید</CardTitle>
                <CardDescription>تماس، بازدید یا یادداشت جدید ثبت کنید</CardDescription>
              </div>
            </CardHeader>

            <form onSubmit={handleAddInteraction} className="space-y-3.5">
              <Select
                label="نوع تعامل"
                value={interactionType}
                onChange={(event) => setInteractionType(event.target.value)}
                options={INTERACTION_OPTIONS}
              />
              <Input
                label="عنوان"
                required
                value={interactionTitle}
                onChange={(event) => setInteractionTitle(event.target.value)}
                placeholder="مثلاً تماس تلفنی برای هماهنگی بازدید"
              />
              <Textarea
                label="جزئیات"
                optional
                rows={3}
                value={interactionNote}
                onChange={(event) => setInteractionNote(event.target.value)}
                placeholder="نتیجه گفتگو یا بازخورد مشتری..."
              />
              <Button type="submit" icon={MessageSquarePlus} className="w-full">
                ثبت در تاریخچه
              </Button>
            </form>
          </Card>
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-7">
          <Card className="p-5 sm:p-6">
            <CardHeader className="pb-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Target className="size-4 text-amber-600" aria-hidden="true" />
                  فایل‌های پیشنهادی بر اساس تطبیق هوشمند
                </CardTitle>
                <CardDescription>
                  بهترین فایل‌های فعال مطابق با بودجه و معیارهای این مشتری
                </CardDescription>
              </div>
            </CardHeader>

            {topMatches.length ? (
              <div className="space-y-3">
                {topMatches.map(({ property, match }) => {
                  const priceLines = getPropertyPriceLines(property, { compact: true });
                  return (
                    <div
                      key={property.id}
                      className="flex flex-col gap-3 rounded-2xl border border-line bg-ivory-25 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={match.qualityMeta.tone}>
                            {formatPercent(match.score)} · {match.qualityMeta.label}
                          </Badge>
                          <PropertyStatusBadge status={property.status} />
                        </div>
                        <Link
                          href={`/properties/${property.id}`}
                          className="block truncate text-sm font-bold text-ink hover:text-navy-700 hover:underline"
                        >
                          {property.title}
                        </Link>
                        <p className="text-xs text-muted">
                          {property.district} · {faNumber(property.area)} متر · {priceLines.primary}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={Sparkles}
                          onClick={() => handlePropose(property)}
                        >
                          پیشنهاد ملک
                        </Button>
                        <Button
                          href={`/properties/${property.id}`}
                          size="sm"
                          variant="ghost"
                          iconEnd={ArrowUpLeft}
                        >
                          جزئیات
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={Target}
                title="فایل فعالی یافت نشد"
                description="در حال حاضر فایل فعالی برای مقایسه با این مشتری وجود ندارد."
              />
            )}
          </Card>

          <Card className="p-5 sm:p-6">
            <CardHeader className="pb-4">
              <div>
                <CardTitle>تاریخچه تعاملات</CardTitle>
                <CardDescription>
                  مشاور مسئول: {agent?.name || "تعیین‌نشده"} · آخرین تماس{" "}
                  {formatRelativeTime(customer.lastContact)}
                </CardDescription>
              </div>
            </CardHeader>

            {customer.interactions?.length ? (
              <ol className="space-y-4">
                {customer.interactions.map((item) => {
                  const meta = INTERACTION_TYPE_META[item.type] || INTERACTION_TYPE_META.note;
                  const actor = team.find((member) => member.id === item.by);
                  return (
                    <li
                      key={item.id}
                      className="flex items-start gap-3 border-b border-line pb-4 last:border-0 last:pb-0"
                    >
                      <Avatar name={actor?.name || "مشاور"} size="sm" className="mt-0.5" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge tone={meta.tone}>{meta.label}</Badge>
                            <span className="text-sm font-bold text-ink">{item.title}</span>
                          </div>
                          <span className="text-[11px] text-muted">
                            {formatJalaliDateTime(item.at)}
                          </span>
                        </div>
                        {item.note ? (
                          <p className="text-xs leading-6 text-ink-soft">{item.note}</p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <EmptyState
                icon={MessageSquarePlus}
                title="هنوز تعاملی ثبت نشده است"
                description="از فرم ستون مقابل اولین تماس یا یادداشت این مشتری را ثبت کنید."
              />
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={followupModalOpen}
        onClose={() => setFollowupModalOpen(false)}
        title={`ثبت پیگیری برای ${customer.name}`}
        size="sm"
      >
        <form onSubmit={handleAddFollowup} className="space-y-4">
          <Input
            label="عنوان پیگیری"
            required
            value={followupTitle}
            onChange={(event) => setFollowupTitle(event.target.value)}
            placeholder="مثلاً ارسال فایل‌های جدید و پیگیری بازدید"
          />
          <Select
            label="نوع پیگیری"
            value={followupType}
            onChange={(event) => setFollowupType(event.target.value)}
            options={FOLLOWUP_TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          />
          <Input
            label="تاریخ سررسید"
            type="date"
            required
            value={followupDueDate}
            onChange={(event) => setFollowupDueDate(event.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFollowupModalOpen(false)}>
              انصراف
            </Button>
            <Button type="submit">ثبت پیگیری</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
