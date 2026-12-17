"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  Clock3,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { FollowupPriorityBadge } from "@/components/ui/status-badge";
import { Tabs } from "@/components/ui/tabs";
import {
  CUSTOMER_PRIORITY_OPTIONS,
  FOLLOWUP_TYPE_META,
  FOLLOWUP_TYPE_OPTIONS,
} from "@/data/constants";
import { addDaysToToday } from "@/lib/dates";
import {
  FOLLOWUP_BUCKET_META,
  getFollowupBucket,
  getFollowupBuckets,
  getFollowupDueLabel,
} from "@/lib/followups";
import { normalizeText } from "@/lib/format";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

export default function FollowUpsPage() {
  const {
    followups,
    customers,
    properties,
    addFollowUp,
    completeFollowUp,
    reopenFollowUp,
    snoozeFollowUp,
  } = useAppState();
  const { toast } = useToast();

  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [formTitle, setFormTitle] = useState("");
  const [formCustomerId, setFormCustomerId] = useState(() => customers[0]?.id || "");
  const [formPropertyId, setFormPropertyId] = useState("");
  const [formType, setFormType] = useState("call");
  const [formPriority, setFormPriority] = useState("medium");
  const [formDueDate, setFormDueDate] = useState(() => addDaysToToday(1));
  const [formDueTime, setFormDueTime] = useState("10:30");
  const [formNote, setFormNote] = useState("");

  const buckets = useMemo(() => getFollowupBuckets(followups), [followups]);

  const tabItems = [
    { value: "all", label: "همه باز", count: buckets.overdue.length + buckets.today.length + buckets.upcoming.length },
    { value: "overdue", label: "عقب‌افتاده", count: buckets.overdue.length },
    { value: "today", label: "امروز", count: buckets.today.length },
    { value: "upcoming", label: "پیش‌رو", count: buckets.upcoming.length },
    { value: "done", label: "انجام‌شده", count: buckets.done.length },
  ];

  const visibleFollowups = useMemo(() => {
    const base =
      tab === "all"
        ? [...buckets.overdue, ...buckets.today, ...buckets.upcoming]
        : buckets[tab] || [];

    const normalizedQuery = normalizeText(query);
    if (!normalizedQuery) return base;

    return base.filter((followup) => {
      const customer = customers.find((c) => c.id === followup.customerId);
      const property = properties.find((p) => p.id === followup.propertyId);
      const haystack = normalizeText(
        [followup.title, followup.note, customer?.name, property?.title].join(" "),
      );
      return haystack.includes(normalizedQuery);
    });
  }, [buckets, customers, properties, query, tab]);

  function handleCreate(event) {
    event.preventDefault();
    if (!formTitle.trim() || !formCustomerId) return;

    addFollowUp({
      title: formTitle.trim(),
      customerId: formCustomerId,
      propertyId: formPropertyId || null,
      type: formType,
      priority: formPriority,
      dueDate: formDueDate,
      dueTime: formDueTime,
      note: formNote.trim(),
    });

    setModalOpen(false);
    setFormTitle("");
    setFormNote("");
    toast({
      title: "پیگیری جدید ثبت شد",
      description: "یادآور در زمان‌بندی پیگیری‌ها قرار گرفت.",
      tone: "success",
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="زمان‌بندی و یادآورها"
        title="پیگیری‌های مشتریان"
        description="تماس‌ها، بازدیدها و جلسات پیش‌رو را مدیریت کنید تا هیچ پیگیری مهمی فراموش نشود."
        actions={
          <Button icon={Plus} onClick={() => setModalOpen(true)}>
            ثبت پیگیری جدید
          </Button>
        }
      />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <Tabs tabs={tabItems} value={tab} onChange={setTab} ariaLabel="فیلتر پیگیری‌ها" />
        <div className="w-full md:w-72">
          <Input
            icon={Search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="جستجو در پیگیری‌ها..."
            aria-label="جستجو در پیگیری‌ها"
          />
        </div>
      </div>

      {visibleFollowups.length ? (
        <div className="space-y-3">
          {visibleFollowups.map((followup) => {
            const customer = customers.find((item) => item.id === followup.customerId);
            const property = properties.find((item) => item.id === followup.propertyId);
            const bucket = getFollowupBucket(followup);
            const bucketMeta = FOLLOWUP_BUCKET_META[bucket];
            const typeMeta = FOLLOWUP_TYPE_META[followup.type];
            const isDone = followup.status === "done";

            return (
              <Card key={followup.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={bucketMeta.tone} dot>
                        {bucketMeta.label}
                      </Badge>
                      <FollowupPriorityBadge priority={followup.priority} />
                      {typeMeta ? (
                        <Badge tone={typeMeta.tone}>{typeMeta.label}</Badge>
                      ) : null}
                    </div>

                    <h2 className="text-base font-bold text-ink">{followup.title}</h2>

                    {followup.note ? (
                      <p className="text-xs leading-6 text-ink-soft">{followup.note}</p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      {customer ? (
                        <Link
                          href={`/customers/${customer.id}`}
                          className="font-semibold text-navy-800 hover:underline"
                        >
                          مشتری: {customer.name}
                        </Link>
                      ) : null}
                      {property ? (
                        <Link
                          href={`/properties/${property.id}`}
                          className="hover:text-navy-800 hover:underline"
                        >
                          ملک: {property.title}
                        </Link>
                      ) : null}
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="size-3.5" aria-hidden="true" />
                        {getFollowupDueLabel(followup)}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {isDone ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={RotateCcw}
                        onClick={() => {
                          if (reopenFollowUp(followup.id)) {
                            toast({ title: "پیگیری بازگشایی شد", tone: "info" });
                          }
                        }}
                      >
                        بازگشایی
                      </Button>
                    ) : (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            if (snoozeFollowUp(followup.id, 2)) {
                              toast({
                                title: "پیگیری ۲ روز به تعویق افتاد",
                                tone: "info",
                              });
                            }
                          }}
                        >
                          تعویق ۲ روز
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          icon={CheckCircle2}
                          onClick={() => {
                            if (completeFollowUp(followup.id)) {
                              toast({
                                title: "پیگیری انجام شد",
                                tone: "success",
                              });
                            }
                          }}
                        >
                          انجام شد
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={CalendarClock}
          title="پیگیری‌ای در این بخش وجود ندارد"
          description="می‌توانید تب دیگری را بررسی کنید یا پیگیری جدیدی ثبت کنید."
          action={
            <Button variant="secondary" icon={Plus} onClick={() => setModalOpen(true)}>
              ثبت پیگیری جدید
            </Button>
          }
        />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="ثبت پیگیری جدید"
        description="زمان و جزئیات تماس یا بازدید بعدی را مشخص کنید."
        size="md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label="عنوان پیگیری"
            required
            value={formTitle}
            onChange={(event) => setFormTitle(event.target.value)}
            placeholder="مثلاً تماس برای نتیجه بازدید"
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="مشتری"
              required
              value={formCustomerId}
              onChange={(event) => setFormCustomerId(event.target.value)}
              options={customers.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Select
              label="فایل ملکی مرتبط"
              optional
              value={formPropertyId}
              onChange={(event) => setFormPropertyId(event.target.value)}
              options={[
                { value: "", label: "بدون فایل مشخص" },
                ...properties.map((p) => ({ value: p.id, label: p.title })),
              ]}
            />
            <Select
              label="نوع اقدام"
              value={formType}
              onChange={(event) => setFormType(event.target.value)}
              options={FOLLOWUP_TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
            <Select
              label="اولویت"
              value={formPriority}
              onChange={(event) => setFormPriority(event.target.value)}
              options={CUSTOMER_PRIORITY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
            <Input
              label="تاریخ سررسید"
              type="date"
              required
              value={formDueDate}
              onChange={(event) => setFormDueDate(event.target.value)}
            />
            <Input
              label="ساعت"
              type="time"
              value={formDueTime}
              onChange={(event) => setFormDueTime(event.target.value)}
            />
          </div>

          <Textarea
            label="یادداشت"
            optional
            rows={2}
            value={formNote}
            onChange={(event) => setFormNote(event.target.value)}
            placeholder="نکات مهم برای یادآوری..."
          />

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              انصراف
            </Button>
            <Button type="submit">ثبت پیگیری</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
