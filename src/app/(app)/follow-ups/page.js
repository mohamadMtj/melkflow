"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select, Textarea } from "@/components/ui/form";
import { PageLoading } from "@/components/ui/loading-state";
import { Modal } from "@/components/ui/modal";
import { FollowupPriorityBadge } from "@/components/ui/status-badge";
import { Tabs } from "@/components/ui/tabs";
import {
  CUSTOMER_PRIORITY_OPTIONS,
  FOLLOWUP_TYPE_META,
  FOLLOWUP_TYPE_OPTIONS,
  VISIT_DECISION_META,
} from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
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
  const { currentUser, hasPerm, getScope, refreshFollowupSummary } = useAppState();
  const { toast } = useToast();

  const canCreate = hasPerm("followups.create");
  const canEdit = hasPerm("followups.edit");
  const canDelete = hasPerm("followups.delete");
  const canViewCustomers = hasPerm("customers.view");
  const canViewProperties = hasPerm("properties.view");
  const canViewVisits = hasPerm("visits.view");
  const canAssignOthers = getScope("followups")?.manageScope === "workspace";

  const [followups, setFollowups] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [properties, setProperties] = useState([]);
  const [customerVisits, setCustomerVisits] = useState([]);
  const [assignees, setAssignees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [formTitle, setFormTitle] = useState("");
  const [formCustomerId, setFormCustomerId] = useState("");
  const [formPropertyId, setFormPropertyId] = useState("");
  const [formVisitItemId, setFormVisitItemId] = useState("");
  const [formAssigneeId, setFormAssigneeId] = useState("");
  const [formType, setFormType] = useState("call");
  const [formPriority, setFormPriority] = useState("medium");
  const [formDueDate, setFormDueDate] = useState(() => addDaysToToday(1));
  const [formDueTime, setFormDueTime] = useState("10:30");
  const [formNote, setFormNote] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorState(null);

    const [fuRes, custRes, propRes, assignRes] = await Promise.all([
      apiFetch("/api/follow-ups?pageSize=100"),
      canViewCustomers ? apiFetch("/api/customers?pageSize=100") : Promise.resolve(null),
      canViewProperties ? apiFetch("/api/properties?pageSize=100") : Promise.resolve(null),
      canAssignOthers ? apiFetch("/api/team/assignees") : Promise.resolve(null),
    ]);

    if (!fuRes.ok) {
      setErrorState({ status: fuRes.status, message: fuRes.message });
      setFollowups([]);
      setLoading(false);
      return;
    }

    setFollowups(fuRes.data.items || []);
    if (custRes?.ok) {
      const list = custRes.data.items || [];
      setCustomers(list);
      setFormCustomerId((prev) => prev || list[0]?.id || "");
    }
    if (propRes?.ok) {
      setProperties(propRes.data.items || []);
    }
    if (assignRes?.ok) {
      setAssignees(assignRes.data.assignees || []);
    }

    setLoading(false);
  }, [canAssignOthers, canViewCustomers, canViewProperties]);

  useEffect(() => {
    queueMicrotask(() => {
      loadData();
    });
  }, [loadData]);

  useEffect(() => {
    if (!modalOpen || !canViewVisits || !formCustomerId) return;
    let active = true;
    apiFetch(`/api/visits?customerId=${formCustomerId}&pageSize=20`).then((res) => {
      if (active && res.ok) setCustomerVisits(res.data?.items || []);
    });
    return () => {
      active = false;
    };
  }, [canViewVisits, formCustomerId, modalOpen]);

  const resolvedAssigneeId = formAssigneeId || currentUser?.id || "";

  const buckets = useMemo(() => getFollowupBuckets(followups), [followups]);

  const tabItems = [
    {
      value: "all",
      label: "همه باز",
      count: buckets.overdue.length + buckets.today.length + buckets.upcoming.length,
    },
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
      const haystack = normalizeText(
        [
          followup.title,
          followup.note,
          followup.customer?.name,
          followup.property?.title,
        ].join(" "),
      );
      return haystack.includes(normalizedQuery);
    });
  }, [buckets, query, tab]);

  async function handleCreate(event) {
    event.preventDefault();
    if (submitting || !formTitle.trim() || !formCustomerId) return;
    setSubmitting(true);
    setFormError("");

    try {
      const res = await apiFetch("/api/follow-ups", {
        method: "POST",
        body: {
          title: formTitle.trim(),
          customerId: formCustomerId,
          propertyId: formPropertyId || null,
          ...(formVisitItemId ? { visitItemId: formVisitItemId } : {}),
          ...(canAssignOthers && resolvedAssigneeId ? { assigneeId: resolvedAssigneeId } : {}),
          type: formType,
          priority: formPriority,
          dueDate: formDueDate,
          dueTime: formDueTime,
          note: formNote.trim(),
        },
      });
      if (!res.ok) {
        setFormError(res.message);
        toast({ title: "ثبت پیگیری ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      setFollowups((prev) => [res.data.followup, ...prev]);
      setModalOpen(false);
      setFormTitle("");
      setFormNote("");
      setFormPropertyId("");
      setFormVisitItemId("");
      refreshFollowupSummary();
      toast({
        title: "پیگیری جدید ثبت شد",
        description: "یادآور در زمان‌بندی پیگیری‌ها قرار گرفت.",
        tone: "success",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePatch(followup, patch, successTitle) {
    if (busyId) return;
    setBusyId(followup.id);
    try {
      const res = await apiFetch(`/api/follow-ups/${followup.id}`, {
        method: "PATCH",
        body: patch,
      });
      if (!res.ok) {
        toast({ title: "به‌روزرسانی پیگیری ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      setFollowups((prev) =>
        prev.map((item) => (item.id === followup.id ? res.data.followup : item)),
      );
      refreshFollowupSummary();
      toast({ title: successTitle, tone: patch.status === "done" ? "success" : "info" });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(followup) {
    if (busyId) return;
    setBusyId(followup.id);
    try {
      const res = await apiFetch(`/api/follow-ups/${followup.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast({ title: "حذف پیگیری ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      setFollowups((prev) => prev.filter((item) => item.id !== followup.id));
      refreshFollowupSummary();
      toast({ title: "پیگیری حذف شد", tone: "success" });
    } finally {
      setBusyId(null);
    }
  }

  if (errorState?.status === 403) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="دسترسی به پیگیری‌ها مجاز نیست"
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
        eyebrow="زمان‌بندی و یادآورها"
        title="پیگیری‌های مشتریان"
        description="تماس‌ها، بازدیدها و جلسات پیش‌رو را مدیریت کنید تا هیچ پیگیری مهمی فراموش نشود."
        actions={
          canCreate ? (
            <Button icon={Plus} onClick={() => setModalOpen(true)}>
              ثبت پیگیری جدید
            </Button>
          ) : null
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

      {loading ? (
        <PageLoading label="در حال دریافت پیگیری‌ها..." />
      ) : errorState ? (
        <EmptyState
          icon={AlertCircle}
          title="دریافت پیگیری‌ها ممکن نشد"
          description={errorState.message}
          action={
            <Button variant="secondary" icon={RefreshCw} onClick={loadData}>
              تلاش مجدد
            </Button>
          }
        />
      ) : visibleFollowups.length ? (
        <div className="space-y-3">
          {visibleFollowups.map((followup) => {
            const bucket = getFollowupBucket(followup);
            const bucketMeta = FOLLOWUP_BUCKET_META[bucket];
            const typeMeta = FOLLOWUP_TYPE_META[followup.type];
            const isDone = followup.status === "done";
            const isBusy = busyId === followup.id;

            return (
              <Card key={followup.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={bucketMeta.tone} dot>
                        {bucketMeta.label}
                      </Badge>
                      <FollowupPriorityBadge priority={followup.priority} />
                      {typeMeta ? <Badge tone={typeMeta.tone}>{typeMeta.label}</Badge> : null}
                      {followup.visitItem ? (
                        <Badge tone="navy">
                          مرتبط با بازدید
                          {VISIT_DECISION_META[followup.visitItem.decision]
                            ? ` (${VISIT_DECISION_META[followup.visitItem.decision].label})`
                            : ""}
                        </Badge>
                      ) : null}
                    </div>

                    <h2 className="text-base font-bold text-ink">{followup.title}</h2>

                    {followup.note ? (
                      <p className="text-xs leading-6 text-ink-soft">{followup.note}</p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      {followup.customer ? (
                        <Link
                          href={`/customers/${followup.customer.id}`}
                          className="font-semibold text-navy-800 hover:underline"
                        >
                          مشتری: {followup.customer.name}
                        </Link>
                      ) : null}
                      {followup.property ? (
                        <Link
                          href={`/properties/${followup.property.id}`}
                          className="hover:text-navy-800 hover:underline"
                        >
                          ملک: {followup.property.title}
                        </Link>
                      ) : null}
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="size-3.5" aria-hidden="true" />
                        {getFollowupDueLabel(followup)}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {canEdit ? (
                      isDone ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={RotateCcw}
                          disabled={isBusy}
                          onClick={() =>
                            handlePatch(followup, { status: "pending" }, "پیگیری بازگشایی شد")
                          }
                        >
                          بازگشایی
                        </Button>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() =>
                              handlePatch(
                                followup,
                                { dueDate: addDaysToToday(2) },
                                "پیگیری ۲ روز به تعویق افتاد",
                              )
                            }
                          >
                            تعویق ۲ روز
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            icon={CheckCircle2}
                            disabled={isBusy}
                            onClick={() =>
                              handlePatch(followup, { status: "done" }, "پیگیری انجام شد")
                            }
                          >
                            انجام شد
                          </Button>
                        </>
                      )
                    ) : null}
                    {canDelete ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={Trash2}
                        disabled={isBusy}
                        aria-label="حذف پیگیری"
                        onClick={() => handleDelete(followup)}
                      />
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={CalendarClock}
          title="پیگیری‌ای در این بخش نیست"
          description="همه پیگیری‌های این دسته انجام شده یا هنوز یادآوری ثبت نشده است."
          action={
            canCreate ? (
              <Button icon={Plus} onClick={() => setModalOpen(true)}>
                ثبت پیگیری
              </Button>
            ) : null
          }
        />
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!submitting) setModalOpen(false);
        }}
        title="ثبت پیگیری جدید"
        description="برای تماس، بازدید یا جلسه بعدی یادآور ثبت کنید."
        size="md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
            >
              {formError}
            </div>
          ) : null}
          <Input
            label="عنوان پیگیری"
            required
            value={formTitle}
            onChange={(event) => setFormTitle(event.target.value)}
            placeholder="مثلاً تماس تلفنی جهت نهایی کردن زمان بازدید"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="مشتری"
              required
              value={formCustomerId}
              onChange={(event) => {
                setFormCustomerId(event.target.value);
                setFormVisitItemId("");
              }}
              options={customers.map((customer) => ({
                value: customer.id,
                label: customer.name,
              }))}
              placeholder={customers.length ? "انتخاب مشتری" : "ابتدا مشتری ثبت کنید"}
            />
            <Select
              label="ملک مرتبط"
              optional
              value={formPropertyId}
              onChange={(event) => setFormPropertyId(event.target.value)}
              options={[
                { value: "", label: "بدون فایل مشخص" },
                ...properties.map((property) => ({
                  value: property.id,
                  label: `${property.code} · ${property.title}`,
                })),
              ]}
            />
            {canViewVisits && customerVisits.some((v) => v.items?.length) ? (
              <div className="sm:col-span-2">
                <Select
                  label="آیتم بازدید مرتبط"
                  optional
                  value={formVisitItemId}
                  onChange={(event) => {
                    const nextItemId = event.target.value;
                    setFormVisitItemId(nextItemId);
                    if (nextItemId) {
                      for (const v of customerVisits) {
                        const matched = (v.items || []).find((i) => i.id === nextItemId);
                        if (matched?.propertyId) {
                          setFormPropertyId(matched.propertyId);
                          break;
                        }
                      }
                    }
                  }}
                  options={[
                    { value: "", label: "بدون اتصال به بازدید" },
                    ...customerVisits.flatMap((v) =>
                      (v.items || []).map((item) => ({
                        value: item.id,
                        label: `${item.property?.title || "ملک"} — ${VISIT_DECISION_META[item.decision]?.label || item.decision}`,
                      })),
                    ),
                  ]}
                />
              </div>
            ) : null}
            <Select
              label="نوع پیگیری"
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
          {canAssignOthers && assignees.length > 0 ? (
            <Select
              label="مسئول پیگیری"
              value={resolvedAssigneeId}
              onChange={(event) => setFormAssigneeId(event.target.value)}
              options={assignees.map((member) => ({ value: member.id, label: member.name }))}
            />
          ) : null}
          <Textarea
            label="یادداشت"
            optional
            rows={2}
            value={formNote}
            onChange={(event) => setFormNote(event.target.value)}
            placeholder="نکات مهم برای این پیگیری..."
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" disabled={submitting} onClick={() => setModalOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" disabled={submitting || !customers.length}>
              {submitting ? "در حال ثبت..." : "ثبت پیگیری"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
