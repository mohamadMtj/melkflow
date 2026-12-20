"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Lock,
  MapPinCheck,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/form";
import { PageLoading } from "@/components/ui/loading-state";
import { Modal } from "@/components/ui/modal";
import {
  VisitDecisionBadge,
  VisitInterestBadge,
  VisitStatusBadge,
} from "@/components/ui/status-badge";
import { RecordVisitModal, ReopenVisitModal } from "@/components/visits/record-visit-modal";
import { FOLLOWUP_TYPE_OPTIONS, VISIT_STATUS_OPTIONS } from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { addDaysToToday } from "@/lib/dates";
import { faNumber, formatJalaliDateTime, formatPhone } from "@/lib/format";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

const PAGE_SIZE = 20;

export default function VisitsPage() {
  const { hasPerm, refreshFollowupSummary } = useAppState();
  const { toast } = useToast();

  const canCreate = hasPerm("visits.create");
  const canEdit = hasPerm("visits.edit");
  const canDelete = hasPerm("visits.delete");
  const canCreateFollowup = hasPerm("followups.create");
  const canViewCustomers = hasPerm("customers.view");
  const canViewProperties = hasPerm("properties.view");

  const [visits, setVisits] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [properties, setProperties] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const [statusFilter, setStatusFilter] = useState("all");
  const [customerFilter, setCustomerFilter] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingVisit, setEditingVisit] = useState(null);
  const [reopeningVisit, setReopeningVisit] = useState(null);

  const [followupTarget, setFollowupTarget] = useState(null);
  const [followupTitle, setFollowupTitle] = useState("");
  const [followupDueDate, setFollowupDueDate] = useState(() => addDaysToToday(1));
  const [followupType, setFollowupType] = useState("call");
  const [followupSubmitting, setFollowupSubmitting] = useState(false);

  const loadVisits = useCallback(
    async (page = 1, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setErrorState(null);

      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("pageSize", String(PAGE_SIZE));
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (customerFilter) params.set("customerId", customerFilter);
      if (propertyFilter) params.set("propertyId", propertyFilter);

      const res = await apiFetch(`/api/visits?${params.toString()}`);
      if (!res.ok) {
        setErrorState({ status: res.status, message: res.message });
        if (!append) setVisits([]);
      } else {
        const nextItems = res.data?.items || [];
        setVisits((prev) => (append ? [...prev, ...nextItems] : nextItems));
        setPagination(
          res.data?.pagination || {
            page,
            pageSize: PAGE_SIZE,
            total: nextItems.length,
            totalPages: 1,
          },
        );
      }

      setLoading(false);
      setLoadingMore(false);
    },
    [customerFilter, propertyFilter, statusFilter],
  );

  useEffect(() => {
    queueMicrotask(() => {
      loadVisits(1, false);
    });
  }, [loadVisits]);

  useEffect(() => {
    let active = true;
    Promise.all([
      canViewCustomers ? apiFetch("/api/customers?pageSize=100") : Promise.resolve(null),
      canViewProperties ? apiFetch("/api/properties?pageSize=100") : Promise.resolve(null),
    ]).then(([custRes, propRes]) => {
      if (!active) return;
      if (custRes?.ok) setCustomers(custRes.data?.items || []);
      if (propRes?.ok) setProperties(propRes.data?.items || []);
    });
    return () => {
      active = false;
    };
  }, [canViewCustomers, canViewProperties]);

  async function handleComplete(visit) {
    if (busyId) return;
    setBusyId(visit.id);
    try {
      const res = await apiFetch(`/api/visits/${visit.id}`, {
        method: "PATCH",
        body: { status: "completed" },
      });
      if (!res.ok) {
        toast({ title: "تکمیل بازدید ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({ title: "بازدید انجام شد", tone: "success" });
      loadVisits(1, false);
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(visit) {
    if (busyId) return;
    setBusyId(visit.id);
    try {
      const res = await apiFetch(`/api/visits/${visit.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast({ title: "لغو بازدید ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({ title: "بازدید لغو شد (سابقه حفظ شد)", tone: "success" });
      loadVisits(1, false);
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateFollowup(event) {
    event.preventDefault();
    if (!followupTarget || followupSubmitting || !followupTitle.trim()) return;
    setFollowupSubmitting(true);
    try {
      const res = await apiFetch("/api/follow-ups", {
        method: "POST",
        body: {
          title: followupTitle.trim(),
          customerId: followupTarget.customerId,
          propertyId: followupTarget.propertyId,
          visitItemId: followupTarget.visitItemId,
          dueDate: followupDueDate,
          type: followupType,
        },
      });
      if (!res.ok) {
        toast({ title: "ثبت پیگیری ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      setFollowupTarget(null);
      setFollowupTitle("");
      refreshFollowupSummary();
      toast({ title: "پیگیری مرتبط با بازدید ثبت شد", tone: "success" });
      loadVisits(1, false);
    } finally {
      setFollowupSubmitting(false);
    }
  }

  if (errorState?.status === 403) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="دسترسی به بخش بازدیدها مجاز نیست"
        description={errorState.message}
        action={
          <Button href="/dashboard" variant="secondary">
            بازگشت به داشبورد
          </Button>
        }
      />
    );
  }

  const remaining = Math.max(0, pagination.total - visits.length);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="مدیریت بازدیدهای ملکی"
        title="جلسات بازدید"
        description="ثبت بازدیدهای تک‌ملکی و چندملکی با تفکیک بازخورد عمومی از یادداشت محرمانه داخلی."
        actions={
          canCreate ? (
            <Button
              icon={Plus}
              onClick={() => {
                setEditingVisit(null);
                setModalOpen(true);
              }}
            >
              ثبت بازدید جدید
            </Button>
          ) : null
        }
      />

      <Card className="p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-3">
          <Select
            aria-label="وضعیت بازدید"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: "all", label: "همه وضعیت‌ها" },
              ...VISIT_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
            ]}
          />
          {canViewCustomers ? (
            <Select
              aria-label="فیلتر بر اساس شخص"
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              options={[
                { value: "", label: "همه اشخاص" },
                ...customers.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          ) : null}
          {canViewProperties ? (
            <Select
              aria-label="فیلتر بر اساس ملک"
              value={propertyFilter}
              onChange={(e) => setPropertyFilter(e.target.value)}
              options={[
                { value: "", label: "همه املاک" },
                ...properties.map((p) => ({ value: p.id, label: `${p.code} · ${p.title}` })),
              ]}
            />
          ) : null}
        </div>
      </Card>

      {loading ? (
        <PageLoading label="در حال دریافت بازدیدها..." />
      ) : errorState ? (
        <EmptyState
          icon={AlertCircle}
          title="دریافت بازدیدها ممکن نشد"
          description={errorState.message}
          action={
            <Button variant="secondary" icon={RefreshCw} onClick={() => loadVisits(1, false)}>
              تلاش مجدد
            </Button>
          }
        />
      ) : visits.length ? (
        <div className="space-y-4">
          {visits.map((visit) => {
            const isCancelled = visit.status === "cancelled";
            const hasPrivateNotes = Object.prototype.hasOwnProperty.call(visit, "privateNotes");
            return (
              <Card key={visit.id} className="p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <VisitStatusBadge status={visit.status} />
                      <span className="text-sm font-bold text-ink">
                        {formatJalaliDateTime(visit.visitedAt)}
                      </span>
                      <Badge tone="neutral">{faNumber(visit.items?.length || 0)} ملک</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      {visit.customer ? (
                        <Link
                          href={`/customers/${visit.customer.id}`}
                          className="font-bold text-navy-800 hover:underline"
                        >
                          شخص: {visit.customer.name}
                        </Link>
                      ) : null}
                      {visit.customer?.phone ? (
                        <span dir="ltr">{formatPhone(visit.customer.phone)}</span>
                      ) : null}
                      <span>مشاور: {visit.agent?.name || "—"}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canEdit && !isCancelled ? (
                      <>
                        {visit.status !== "completed" ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={CheckCircle2}
                            disabled={busyId === visit.id}
                            onClick={() => handleComplete(visit)}
                          >
                            انجام شد
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={Pencil}
                          onClick={() => {
                            setEditingVisit(visit);
                            setModalOpen(true);
                          }}
                        >
                          ویرایش
                        </Button>
                      </>
                    ) : null}
                    {canDelete && !isCancelled ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={XCircle}
                        disabled={busyId === visit.id}
                        onClick={() => handleCancel(visit)}
                      >
                        لغو
                      </Button>
                    ) : null}
                    {canEdit && isCancelled ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={RotateCcw}
                        onClick={() => setReopeningVisit(visit)}
                      >
                        بازگشایی
                      </Button>
                    ) : null}
                  </div>
                </div>

                {visit.overallFeedback ? (
                  <p className="rounded-xl bg-ivory-25 px-3.5 py-2.5 text-xs leading-6 text-ink-soft">
                    <strong className="text-ink">بازخورد کلی: </strong>
                    {visit.overallFeedback}
                  </p>
                ) : null}

                {hasPrivateNotes && visit.privateNotes ? (
                  <p className="rounded-xl border border-amber-300 bg-amber-50/75 px-3.5 py-2.5 text-xs leading-6 text-amber-950">
                    <Lock className="me-1 inline size-3.5 text-amber-700" aria-hidden="true" />
                    <strong>یادداشت محرمانه داخلی:</strong> {visit.privateNotes}
                  </p>
                ) : null}

                <div className="grid gap-2.5 md:grid-cols-2">
                  {(visit.items || []).map((item) => {
                    const itemHasPrivate = Object.prototype.hasOwnProperty.call(
                      item,
                      "privateNotes",
                    );
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-line bg-ivory-25 p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {item.property ? (
                            <Link
                              href={`/properties/${item.property.id}`}
                              className="text-sm font-bold text-ink hover:text-navy-700 hover:underline"
                            >
                              {item.property.code ? `${item.property.code} · ` : ""}
                              {item.property.title}
                            </Link>
                          ) : (
                            <span className="text-sm font-bold text-ink">ملک</span>
                          )}
                          <div className="flex items-center gap-1.5">
                            <VisitDecisionBadge decision={item.decision} />
                            <VisitInterestBadge level={item.interestLevel} />
                          </div>
                        </div>
                        {item.feedback ? (
                          <p className="text-xs leading-6 text-ink-soft">{item.feedback}</p>
                        ) : null}
                        {item.nextStep ? (
                          <p className="text-[11px] font-medium text-navy-800">
                            گام بعدی: {item.nextStep}
                          </p>
                        ) : null}
                        {itemHasPrivate && item.privateNotes ? (
                          <p className="rounded-lg border border-amber-300 bg-amber-50/75 px-2.5 py-1.5 text-[11px] text-amber-950">
                            <Lock className="me-1 inline size-3 text-amber-700" aria-hidden="true" />
                            {item.privateNotes}
                          </p>
                        ) : null}
                        {canCreateFollowup && visit.customerId ? (
                          <div className="pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setFollowupTarget({
                                  customerId: visit.customerId,
                                  propertyId: item.propertyId,
                                  visitItemId: item.id,
                                  label: item.property?.title || "آیتم بازدید",
                                });
                                setFollowupTitle(
                                  `پیگیری بازدید ${item.property?.title || ""}`.trim(),
                                );
                                setFollowupDueDate(addDaysToToday(1));
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-navy-700 hover:underline"
                            >
                              <CalendarClock className="size-3.5" aria-hidden="true" />
                              ثبت پیگیری برای این ملک
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}

          {remaining > 0 ? (
            <div className="flex justify-center pt-1">
              <Button
                variant="secondary"
                icon={ChevronDown}
                disabled={loadingMore}
                onClick={() => loadVisits(pagination.page + 1, true)}
              >
                {loadingMore
                  ? "در حال بارگذاری..."
                  : `نمایش ${faNumber(Math.min(PAGE_SIZE, remaining))} بازدید بیشتر`}
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <EmptyState
          icon={MapPinCheck}
          title="بازدیدی با این فیلترها پیدا نشد"
          description="جلسه بازدید جدیدی ثبت کنید تا تاریخچه بازدید و بازخورد مشتریان حفظ شود."
          action={
            canCreate ? (
              <Button
                icon={Plus}
                onClick={() => {
                  setEditingVisit(null);
                  setModalOpen(true);
                }}
              >
                ثبت بازدید جدید
              </Button>
            ) : null
          }
        />
      )}

      <RecordVisitModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingVisit(null);
        }}
        visit={editingVisit}
        onSaved={() => loadVisits(1, false)}
      />

      <ReopenVisitModal
        open={Boolean(reopeningVisit)}
        onClose={() => setReopeningVisit(null)}
        visit={reopeningVisit}
        onReopened={() => loadVisits(1, false)}
      />

      <Modal
        open={Boolean(followupTarget)}
        onClose={() => {
          if (!followupSubmitting) setFollowupTarget(null);
        }}
        title="ثبت پیگیری مرتبط با بازدید"
        description={followupTarget?.label ? `ملک: ${followupTarget.label}` : undefined}
        size="sm"
      >
        <form onSubmit={handleCreateFollowup} className="space-y-4">
          <Input
            label="عنوان پیگیری"
            required
            value={followupTitle}
            onChange={(e) => setFollowupTitle(e.target.value)}
          />
          <Select
            label="نوع پیگیری"
            value={followupType}
            onChange={(e) => setFollowupType(e.target.value)}
            options={FOLLOWUP_TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          />
          <Input
            label="تاریخ سررسید"
            type="date"
            required
            value={followupDueDate}
            onChange={(e) => setFollowupDueDate(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={followupSubmitting}
              onClick={() => setFollowupTarget(null)}
            >
              انصراف
            </Button>
            <Button type="submit" disabled={followupSubmitting}>
              {followupSubmitting ? "در حال ثبت..." : "ثبت پیگیری"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
