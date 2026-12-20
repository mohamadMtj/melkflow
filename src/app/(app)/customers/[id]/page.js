"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  ArrowUpLeft,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  Handshake,
  History,
  KeyRound,
  Lock,
  Mail,
  MapPinCheck,
  MessageSquarePlus,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  Undo2,
  UsersRound,
  XCircle,
} from "lucide-react";
import { EditCustomerModal } from "@/components/customers/edit-customer-modal";
import { PersonRoleBadges } from "@/components/customers/person-role-badges";
import { PersonTimeline } from "@/components/customers/person-timeline";
import { RequirementsSection } from "@/components/customers/requirements-section";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeader } from "@/components/layout/page-header";
import { RecordTransactionModal, ReverseTransactionModal } from "@/components/transactions/record-transaction-modal";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select, Textarea } from "@/components/ui/form";
import { PageLoading } from "@/components/ui/loading-state";
import { Modal } from "@/components/ui/modal";
import {
  CustomerPriorityBadge,
  CustomerStatusBadge,
  FollowupPriorityBadge,
  PropertyRelationshipBadge,
  PropertyStatusBadge,
  TransactionPartyRoleBadge,
  TransactionStatusBadge,
  VisitDecisionBadge,
  VisitInterestBadge,
  VisitStatusBadge,
} from "@/components/ui/status-badge";
import { Tabs } from "@/components/ui/tabs";
import { RecordVisitModal, ReopenVisitModal } from "@/components/visits/record-visit-modal";
import {
  DEAL_TYPES,
  FOLLOWUP_TYPE_META,
  FOLLOWUP_TYPE_OPTIONS,
  INTERACTION_TYPE_META,
  PROPERTY_TYPES,
} from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { addDaysToToday } from "@/lib/dates";
import {
  FOLLOWUP_BUCKET_META,
  getFollowupBucket,
  getFollowupDueLabel,
} from "@/lib/followups";
import {
  faNumber,
  formatJalaliDateTime,
  formatPercent,
  formatPhone,
  formatRelativeTime,
  formatToman,
  getPropertyPriceLines,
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
  const { hasPerm, refreshFollowupSummary } = useAppState();
  const { toast } = useToast();

  const canEditCustomer = hasPerm("customers.edit");
  const canArchive = hasPerm("customers.delete");
  const canCreateInteraction = hasPerm("customers.interactions.create");
  const canDeleteInteraction = hasPerm("customers.interactions.delete");
  const canViewProperties = hasPerm("properties.view");
  const canViewVisits = hasPerm("visits.view");
  const canCreateVisit = hasPerm("visits.create");
  const canEditVisit = hasPerm("visits.edit");
  const canDeleteVisit = hasPerm("visits.delete");
  const canViewTransactions = hasPerm("transactions.view");
  const canCreateTransaction = hasPerm("transactions.create");
  const canEditTransaction = hasPerm("transactions.edit");
  const canReverseTransaction = hasPerm("transactions.reverse");
  const canViewFollowups = hasPerm("followups.view");
  const canCreateFollowup = hasPerm("followups.create");
  const canEditFollowup = hasPerm("followups.edit");

  const [profile, setProfile] = useState(null);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [timelineRefresh, setTimelineRefresh] = useState(0);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [editingVisit, setEditingVisit] = useState(null);
  const [reopeningVisit, setReopeningVisit] = useState(null);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [reversingTx, setReversingTx] = useState(null);

  const [interactionType, setInteractionType] = useState("call");
  const [interactionTitle, setInteractionTitle] = useState("");
  const [interactionNote, setInteractionNote] = useState("");
  const [interactionSubmitting, setInteractionSubmitting] = useState(false);

  const [followupModalOpen, setFollowupModalOpen] = useState(false);
  const [followupTitle, setFollowupTitle] = useState("");
  const [followupDueDate, setFollowupDueDate] = useState(() => addDaysToToday(1));
  const [followupType, setFollowupType] = useState("call");
  const [followupPropertyId, setFollowupPropertyId] = useState("");
  const [followupVisitItemId, setFollowupVisitItemId] = useState("");
  const [followupContextLabel, setFollowupContextLabel] = useState("");
  const [followupSubmitting, setFollowupSubmitting] = useState(false);

  const [archiving, setArchiving] = useState(false);
  const [proposingId, setProposingId] = useState(null);
  const [confirmingRole, setConfirmingRole] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setErrorState(null);
    const res = await apiFetch(`/api/customers/${id}?includeProfile=true`);
    if (!res.ok) {
      setErrorState({ status: res.status, message: res.message });
      setProfile(null);
    } else {
      setProfile(res.data.profile || { customer: res.data.customer });
      setTimelineRefresh((k) => k + 1);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    queueMicrotask(() => {
      loadProfile();
    });
  }, [loadProfile]);

  useEffect(() => {
    if (!canViewProperties) return;
    let active = true;
    apiFetch("/api/properties?activeOnly=true&pageSize=100").then((res) => {
      if (active && res.ok) setProperties(res.data.items || []);
    });
    return () => {
      active = false;
    };
  }, [canViewProperties]);

  const customer = profile?.customer || null;
  const visits = useMemo(() => profile?.visits || [], [profile]);
  const allTransactions = useMemo(() => profile?.allTransactions || [], [profile]);
  const listedProperties = useMemo(() => profile?.listedProperties || [], [profile]);
  const followups = useMemo(() => profile?.followups || [], [profile]);

  const topMatches = useMemo(() => {
    if (!customer?.requirements || !properties.length) return [];
    return getTopPropertyMatches(properties, customer, { activeOnly: true, limit: 4 });
  }, [customer, properties]);

  const propertyBuckets = useMemo(() => {
    const acquired = allTransactions.filter(
      (tx) =>
        tx.status === "completed" &&
        (tx.parties || []).some(
          (p) => p.customerId === id && (p.role === "buyer" || p.role === "tenant"),
        ),
    );
    const owned = listedProperties.filter((r) => r.relationshipType !== "agency_listing");
    const entrusted = listedProperties.filter((r) => r.relationshipType === "agency_listing");

    const visitedMap = new Map();
    for (const v of visits) {
      for (const item of v.items || []) {
        if (!item.property) continue;
        if (!visitedMap.has(item.propertyId)) {
          visitedMap.set(item.propertyId, {
            item,
            visitDate: v.visitedAt,
            visitStatus: v.status,
          });
        }
      }
    }
    const visitedEntries = [...visitedMap.values()];
    const consideringEntries = visitedEntries.filter((e) => e.item.decision === "considering");
    const rejectedEntries = visitedEntries.filter((e) => e.item.decision === "rejected");

    return {
      acquired,
      owned,
      entrusted,
      visitedEntries,
      consideringEntries,
      rejectedEntries,
      totalCount:
        acquired.length + owned.length + entrusted.length + visitedEntries.length,
    };
  }, [allTransactions, id, listedProperties, visits]);

  async function handleConfirmInferredRole(roleKey) {
    if (!customer || confirmingRole) return;
    setConfirmingRole(roleKey);
    try {
      const currentRoles = (customer.roles || []).map((r) => r.role);
      const res = await apiFetch(`/api/customers/${customer.id}/roles`, {
        method: "PATCH",
        body: {
          roles: currentRoles,
          confirmedRoles: [roleKey],
        },
      });
      if (!res.ok) {
        toast({ title: "تأیید نقش ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({ title: "نقش به‌صورت دستی تأیید شد", tone: "success" });
      loadProfile();
    } finally {
      setConfirmingRole(null);
    }
  }

  async function handleAddInteraction(event) {
    event.preventDefault();
    if (interactionSubmitting || !interactionTitle.trim() || !customer) return;
    setInteractionSubmitting(true);
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/interactions`, {
        method: "POST",
        body: {
          type: interactionType,
          title: interactionTitle.trim(),
          note: interactionNote.trim(),
        },
      });
      if (!res.ok) {
        toast({ title: "ثبت تعامل ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      setInteractionTitle("");
      setInteractionNote("");
      toast({ title: "تعامل ثبت شد", tone: "success" });
      loadProfile();
    } finally {
      setInteractionSubmitting(false);
    }
  }

  async function handleDeleteInteraction(interactionId) {
    if (!customer) return;
    const res = await apiFetch(`/api/customers/${customer.id}/interactions/${interactionId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast({ title: "حذف تعامل ممکن نشد", description: res.message, tone: "error" });
      return;
    }
    toast({ title: "تعامل حذف شد", tone: "success" });
    loadProfile();
  }

  async function handlePropose(property) {
    if (!customer || proposingId) return;
    setProposingId(property.id);
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/interactions`, {
        method: "POST",
        body: {
          type: "proposal",
          title: "پیشنهاد ملک به مشتری",
          note: `${property.title} به‌عنوان گزینه مناسب به مشتری پیشنهاد شد.`,
          propertyId: property.id,
        },
      });
      if (res.ok) {
        toast({
          title: "فایل پیشنهاد شد",
          description: `«${property.title}» در تاریخچه تعاملات ثبت شد.`,
          tone: "success",
        });
        loadProfile();
      } else if (res.code === "ALREADY_PROPOSED") {
        toast({
          title: "قبلاً پیشنهاد شده است",
          description: "این فایل پیش‌تر به این مشتری پیشنهاد شده بود.",
          tone: "info",
        });
      } else {
        toast({ title: "پیشنهاد ملک ممکن نشد", description: res.message, tone: "error" });
      }
    } finally {
      setProposingId(null);
    }
  }

  function openFollowupModal({ propertyId = "", visitItemId = "", contextLabel = "", title = "" } = {}) {
    setFollowupTitle(title);
    setFollowupPropertyId(propertyId);
    setFollowupVisitItemId(visitItemId);
    setFollowupContextLabel(contextLabel);
    setFollowupDueDate(addDaysToToday(1));
    setFollowupType(visitItemId ? "call" : "call");
    setFollowupModalOpen(true);
  }

  async function handleAddFollowup(event) {
    event.preventDefault();
    if (followupSubmitting || !followupTitle.trim() || !customer) return;
    setFollowupSubmitting(true);
    try {
      const res = await apiFetch("/api/follow-ups", {
        method: "POST",
        body: {
          title: followupTitle.trim(),
          customerId: customer.id,
          ...(followupPropertyId ? { propertyId: followupPropertyId } : {}),
          ...(followupVisitItemId ? { visitItemId: followupVisitItemId } : {}),
          dueDate: followupDueDate,
          type: followupType,
          priority: customer.priority || "medium",
        },
      });
      if (!res.ok) {
        toast({ title: "ثبت پیگیری ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      setFollowupModalOpen(false);
      setFollowupTitle("");
      setFollowupPropertyId("");
      setFollowupVisitItemId("");
      setFollowupContextLabel("");
      refreshFollowupSummary();
      toast({ title: "پیگیری ثبت شد", tone: "success" });
      loadProfile();
    } finally {
      setFollowupSubmitting(false);
    }
  }

  async function handleToggleFollowupStatus(fu) {
    if (busyId) return;
    setBusyId(fu.id);
    try {
      const nextStatus = fu.status === "done" ? "pending" : "done";
      const res = await apiFetch(`/api/follow-ups/${fu.id}`, {
        method: "PATCH",
        body: { status: nextStatus },
      });
      if (!res.ok) {
        toast({ title: "تغییر وضعیت پیگیری ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      refreshFollowupSummary();
      toast({
        title: nextStatus === "done" ? "پیگیری انجام شد" : "پیگیری بازگشایی شد",
        tone: "success",
      });
      loadProfile();
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelVisit(visit) {
    if (busyId) return;
    setBusyId(visit.id);
    try {
      const res = await apiFetch(`/api/visits/${visit.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast({ title: "لغو بازدید ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({ title: "بازدید لغو شد (سابقه حفظ شد)", tone: "success" });
      loadProfile();
    } finally {
      setBusyId(null);
    }
  }

  async function handleCompleteVisit(visit) {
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
      toast({ title: "بازدید به‌عنوان انجام‌شده ثبت شد", tone: "success" });
      loadProfile();
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleArchive() {
    if (!customer || archiving) return;
    setArchiving(true);
    try {
      const endpoint = customer.archivedAt
        ? `/api/customers/${customer.id}/restore`
        : `/api/customers/${customer.id}/archive`;
      const res = await apiFetch(endpoint, { method: "POST" });
      if (!res.ok) {
        toast({ title: "تغییر وضعیت بایگانی ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({
        title: customer.archivedAt ? "پرونده بازیابی شد" : "پرونده بایگانی شد",
        description: customer.archivedAt
          ? "پرونده دوباره به فهرست فعال بازگشت."
          : "تمام تاریخچه تعاملات، بازدیدها و معاملات حفظ شد.",
        tone: "success",
      });
      loadProfile();
    } finally {
      setArchiving(false);
    }
  }

  if (loading) {
    return <PageLoading label="در حال بارگذاری پرونده کامل شخص..." />;
  }

  if (errorState?.status === 403) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="دسترسی به این پرونده مجاز نیست"
        description={errorState.message}
        action={
          <Button href="/customers" variant="secondary">
            بازگشت به فهرست افراد
          </Button>
        }
      />
    );
  }

  if (errorState && errorState.status !== 404) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="دریافت پرونده ممکن نشد"
        description={errorState.message}
        action={
          <Button variant="secondary" icon={RefreshCw} onClick={loadProfile}>
            تلاش مجدد
          </Button>
        }
      />
    );
  }

  if (!customer) {
    return (
      <EmptyState
        icon={UsersRound}
        title="پرونده شخص پیدا نشد"
        description="ممکن است این پرونده وجود نداشته باشد یا در محدوده دسترسی شما نباشد."
        action={
          <Button href="/customers" variant="secondary">
            بازگشت به فهرست افراد
          </Button>
        }
      />
    );
  }

  const inferredRoles = (customer.roles || []).filter((r) => r.source === "inferred");
  const tabs = [
    { value: "overview", label: "نمای کلی", icon: UsersRound },
    {
      value: "properties",
      label: "املاک مرتبط",
      icon: Building2,
      count: propertyBuckets.totalCount || undefined,
    },
    ...(canViewVisits
      ? [{ value: "visits", label: "بازدیدها", icon: MapPinCheck, count: visits.length || undefined }]
      : []),
    ...(canViewTransactions
      ? [
          {
            value: "transactions",
            label: "معاملات",
            icon: Handshake,
            count: allTransactions.length || undefined,
          },
        ]
      : []),
    { value: "timeline", label: "خط زمانی", icon: History },
    ...(canViewFollowups
      ? [
          {
            value: "followups",
            label: "پیگیری‌ها",
            icon: CalendarClock,
            count: followups.filter((f) => f.status !== "done").length || undefined,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Breadcrumbs
          items={[
            { label: "داشبورد", href: "/dashboard" },
            { label: "افراد و مشتریان", href: "/customers" },
            { label: customer.name },
          ]}
        />

        <PageHeader
          title={customer.name}
          meta={
            <>
              <CustomerStatusBadge status={customer.status} />
              <CustomerPriorityBadge priority={customer.priority} />
              {customer.archivedAt ? <Badge tone="neutral">بایگانی‌شده</Badge> : null}
              <PersonRoleBadges roles={customer.roles} showProvenance />
              <span className="inline-flex items-center gap-1 text-xs text-muted" dir="ltr">
                <Phone className="size-3.5" aria-hidden="true" />
                {formatPhone(customer.phone)}
              </span>
            </>
          }
          actions={
            <>
              {canEditCustomer ? (
                <Button variant="secondary" icon={Pencil} onClick={() => setEditModalOpen(true)}>
                  ویرایش پرونده
                </Button>
              ) : null}
              {canCreateVisit ? (
                <Button
                  variant="secondary"
                  icon={MapPinCheck}
                  onClick={() => {
                    setEditingVisit(null);
                    setVisitModalOpen(true);
                  }}
                >
                  ثبت بازدید
                </Button>
              ) : null}
              {canCreateTransaction ? (
                <Button
                  variant="secondary"
                  icon={Handshake}
                  onClick={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                >
                  ثبت معامله
                </Button>
              ) : null}
              {canCreateFollowup ? (
                <Button
                  variant="secondary"
                  icon={CalendarClock}
                  onClick={() => openFollowupModal()}
                >
                  ثبت پیگیری
                </Button>
              ) : null}
              {canArchive ? (
                <Button
                  variant="ghost"
                  icon={customer.archivedAt ? RotateCcw : Archive}
                  disabled={archiving}
                  onClick={handleToggleArchive}
                >
                  {customer.archivedAt ? "بازیابی" : "بایگانی"}
                </Button>
              ) : null}
            </>
          }
        />
      </div>

      {inferredRoles.length > 0 && canEditCustomer ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/75 px-4 py-3 text-xs text-amber-900">
          <span>
            برخی نقش‌های این شخص به‌صورت خودکار از نیازمندی قبلی استنباط شده‌اند. در صورت صحت، آن‌ها
            را تأیید کنید:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {inferredRoles.map((r) => (
              <Button
                key={r.id}
                size="sm"
                variant="secondary"
                icon={Check}
                disabled={confirmingRole === r.role}
                onClick={() => handleConfirmInferredRole(r.role)}
              >
                تأیید نقش {r.role === "buyer" ? "خریدار" : r.role === "seller" ? "فروشنده" : "مستأجر"}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <Tabs
        tabs={tabs}
        value={activeTab}
        onChange={setActiveTab}
        variant="underline"
        ariaLabel="بخش‌های پرونده شخص"
      />

      {activeTab === "overview" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-6 lg:col-span-5">
            <Card className="p-5 sm:p-6 space-y-4">
              <CardHeader className="pb-0">
                <div>
                  <CardTitle>اطلاعات پایه و تماس</CardTitle>
                  <CardDescription>مشخصات پرونده واحد شخص</CardDescription>
                </div>
              </CardHeader>

              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                  <dt className="text-muted">شماره اصلی</dt>
                  <dd className="font-bold text-ink" dir="ltr">
                    {formatPhone(customer.phone)}
                  </dd>
                </div>

                {customer.extraPhones?.length ? (
                  <div className="space-y-1.5 border-b border-line pb-2.5">
                    <dt className="text-xs text-muted">شماره‌های اضافی</dt>
                    <dd className="space-y-1">
                      {customer.extraPhones.map((ep) => (
                        <div key={ep.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-ink-soft">
                            {ep.label || "شماره اضافی"}
                            {ep.notes ? ` · ${ep.notes}` : ""}
                          </span>
                          <span className="font-semibold text-ink" dir="ltr">
                            {formatPhone(ep.phone)}
                          </span>
                        </div>
                      ))}
                    </dd>
                  </div>
                ) : null}

                {customer.email ? (
                  <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                    <dt className="flex items-center gap-1 text-muted">
                      <Mail className="size-3.5" aria-hidden="true" />
                      ایمیل
                    </dt>
                    <dd className="font-medium text-ink" dir="ltr">
                      {customer.email}
                    </dd>
                  </div>
                ) : null}

                <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                  <dt className="text-muted">نقش‌ها</dt>
                  <dd>
                    <PersonRoleBadges
                      roles={customer.roles}
                      showProvenance
                      emptyLabel="تعیین‌نشده"
                    />
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                  <dt className="text-muted">مشاور مسئول</dt>
                  <dd className="font-semibold text-ink">
                    {customer.agent?.name || "تعیین‌نشده"}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                  <dt className="text-muted">منبع آشنایی</dt>
                  <dd className="font-medium text-ink-soft">{customer.source || "—"}</dd>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <dt className="text-muted">ثبت / آخرین فعالیت</dt>
                  <dd className="text-ink-soft">
                    {formatJalaliDateTime(customer.createdAt)} ·{" "}
                    {formatRelativeTime(customer.lastContactAt)}
                  </dd>
                </div>
              </dl>

              {customer.notes ? (
                <div className="rounded-2xl border border-line bg-ivory-25 p-3.5 text-xs leading-6 text-ink-soft">
                  <p className="mb-1 font-bold text-ink">یادداشت پرونده</p>
                  {customer.notes}
                </div>
              ) : null}
            </Card>

            <RequirementsSection
              customerId={customer.id}
              requirementsList={customer.requirementsList || []}
              canEdit={canEditCustomer}
              onChanged={loadProfile}
            />

            {canCreateInteraction ? (
              <Card className="p-5 sm:p-6">
                <CardHeader className="pb-4">
                  <div>
                    <CardTitle>ثبت تعامل سریع</CardTitle>
                    <CardDescription>تماس، جلسه یا یادداشت جدید</CardDescription>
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
                    placeholder="مثلاً تماس تلفنی جهت هماهنگی بازدید"
                  />
                  <Textarea
                    label="جزئیات"
                    optional
                    rows={3}
                    value={interactionNote}
                    onChange={(event) => setInteractionNote(event.target.value)}
                    placeholder="نتیجه گفتگو..."
                  />
                  <Button
                    type="submit"
                    icon={MessageSquarePlus}
                    className="w-full"
                    disabled={interactionSubmitting}
                  >
                    {interactionSubmitting ? "در حال ثبت..." : "ثبت در تاریخچه"}
                  </Button>
                </form>
              </Card>
            ) : null}
          </div>

          <div className="min-w-0 space-y-6 lg:col-span-7">
            {canViewProperties ? (
              <Card className="p-5 sm:p-6">
                <CardHeader className="pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        <Target className="size-4 text-amber-600" aria-hidden="true" />
                        فایل‌های پیشنهادی بر اساس تطبیق هوشمند
                      </CardTitle>
                      <CardDescription>
                        بر اساس نیازمندی اصلی این شخص
                      </CardDescription>
                    </div>
                    <Button href="/matching" size="sm" variant="ghost" iconEnd={ArrowUpLeft}>
                      صفحه تطبیق
                    </Button>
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
                              {property.district} · {faNumber(property.area)} متر ·{" "}
                              {priceLines.primary}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {canCreateInteraction ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={Sparkles}
                                disabled={proposingId === property.id}
                                onClick={() => handlePropose(property)}
                              >
                                {proposingId === property.id ? "در حال ثبت..." : "پیشنهاد ملک"}
                              </Button>
                            ) : null}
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
                    title="فایل فعالی برای تطبیق یافت نشد"
                    description="نیازمندی اصلی یا فایل‌های فعال موجود نیست."
                  />
                )}
              </Card>
            ) : null}

            <Card className="p-5 sm:p-6">
              <CardHeader className="pb-4">
                <div>
                  <CardTitle>آخرین تعاملات ثبت‌شده</CardTitle>
                  <CardDescription>
                    برای دیدن همه رویدادها (بازدید، معامله، مالکیت و پیگیری) تب «خط زمانی» را ببینید.
                  </CardDescription>
                </div>
              </CardHeader>

              {customer.interactions?.length ? (
                <ol className="space-y-4">
                  {customer.interactions.slice(0, 8).map((item) => {
                    const meta = INTERACTION_TYPE_META[item.type] || INTERACTION_TYPE_META.note;
                    return (
                      <li
                        key={item.id}
                        className="flex items-start gap-3 border-b border-line pb-4 last:border-0 last:pb-0"
                      >
                        <Avatar name={item.actor?.name || "سیستم"} size="sm" className="mt-0.5" />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone={meta.tone}>{meta.label}</Badge>
                              <span className="text-sm font-bold text-ink">{item.title}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-muted">
                                {formatJalaliDateTime(item.createdAt)}
                              </span>
                              {canDeleteInteraction ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteInteraction(item.id)}
                                  className="rounded-lg p-1 text-muted hover:bg-danger-soft hover:text-danger"
                                  aria-label="حذف تعامل"
                                >
                                  <Trash2 className="size-3.5" aria-hidden="true" />
                                </button>
                              ) : null}
                            </div>
                          </div>
                          {item.property ? (
                            <Link
                              href={`/properties/${item.property.id}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:underline"
                            >
                              <Building2 className="size-3" aria-hidden="true" />
                              {item.property.title}
                            </Link>
                          ) : null}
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
                  description="از فرم ستون مقابل اولین تماس یا یادداشت را ثبت کنید."
                />
              )}
            </Card>
          </div>
        </div>
      ) : null}

      {activeTab === "properties" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5 sm:p-6 space-y-4">
            <CardHeader className="pb-0">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Handshake className="size-4 text-success" aria-hidden="true" />
                  خریداری‌شده / اجاره‌شده (قطعی)
                </CardTitle>
                <CardDescription>فقط معاملات نهایی‌شده (نه صرفاً بازدید یا علاقه)</CardDescription>
              </div>
            </CardHeader>
            {propertyBuckets.acquired.length ? (
              <div className="space-y-3">
                {propertyBuckets.acquired.map((tx) => (
                  <div key={tx.id} className="rounded-2xl border border-line bg-ivory-25 p-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/properties/${tx.propertyId}`}
                        className="text-sm font-bold text-ink hover:text-navy-700 hover:underline"
                      >
                        {tx.property?.title || "ملک"}
                      </Link>
                      <Badge tone="success">{DEAL_TYPES[tx.dealType]} قطعی</Badge>
                    </div>
                    <p className="text-xs text-muted">
                      تاریخ: {formatJalaliDateTime(tx.completedAt || tx.transactionDate)} ·{" "}
                      {tx.dealType === "sale"
                        ? formatToman(tx.finalPrice, { compact: false })
                        : `ودیعه ${formatToman(tx.finalDeposit, { compact: true })} / اجاره ${formatToman(tx.finalMonthlyRent, { compact: true })}`}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted">معامله خرید یا اجاره قطعی ثبت نشده است.</p>
            )}
          </Card>

          <Card className="p-5 sm:p-6 space-y-4">
            <CardHeader className="pb-0">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="size-4 text-navy-700" aria-hidden="true" />
                  املاک تحت مالکیت یا سپرده‌گذاری
                </CardTitle>
                <CardDescription>تفکیک مالک قانونی/فروشنده از سپرده‌گذاری آژانس</CardDescription>
              </div>
            </CardHeader>
            {propertyBuckets.owned.length || propertyBuckets.entrusted.length ? (
              <div className="space-y-3">
                {[...propertyBuckets.owned, ...propertyBuckets.entrusted].map((rel) => (
                  <div key={rel.id} className="rounded-2xl border border-line bg-ivory-25 p-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PropertyRelationshipBadge type={rel.relationshipType} />
                        {!rel.isActive ? <Badge tone="neutral">خاتمه‌یافته</Badge> : null}
                      </div>
                      {rel.property ? <PropertyStatusBadge status={rel.property.status} /> : null}
                    </div>
                    <Link
                      href={`/properties/${rel.propertyId}`}
                      className="block text-sm font-bold text-ink hover:text-navy-700 hover:underline"
                    >
                      {rel.property?.title || "ملک"}
                    </Link>
                    <p className="text-xs text-muted">
                      {rel.property?.district} ·{" "}
                      {rel.property?.agent?.name
                        ? `مشاور مسئول فایل: ${rel.property.agent.name}`
                        : "بدون مشاور مسئول"}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted">
                ملکی با نقش مالک، فروشنده یا سپرده‌گذار ثبت نشده است.
              </p>
            )}
          </Card>

          <Card className="p-5 sm:p-6 space-y-4">
            <CardHeader className="pb-0">
              <div>
                <CardTitle>در حال بررسی (پس از بازدید)</CardTitle>
                <CardDescription>فایل‌هایی که هنوز تصمیم قطعی نگرفته است</CardDescription>
              </div>
            </CardHeader>
            {propertyBuckets.consideringEntries.length ? (
              <div className="space-y-2.5">
                {propertyBuckets.consideringEntries.map(({ item, visitDate }) => (
                  <div key={item.id} className="rounded-2xl border border-line bg-ivory-25 p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/properties/${item.propertyId}`}
                        className="text-sm font-bold text-ink hover:text-navy-700 hover:underline"
                      >
                        {item.property.title}
                      </Link>
                      <VisitInterestBadge level={item.interestLevel} />
                    </div>
                    <p className="text-[11px] text-muted">
                      بازدید: {formatJalaliDateTime(visitDate)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted">موردی در وضعیت «در حال بررسی» وجود ندارد.</p>
            )}
          </Card>

          <Card className="p-5 sm:p-6 space-y-4">
            <CardHeader className="pb-0">
              <div>
                <CardTitle>بازدیدشده / ردشده</CardTitle>
                <CardDescription>خلاصه املاک بازدیدشده و موارد ردشده</CardDescription>
              </div>
            </CardHeader>
            {propertyBuckets.visitedEntries.length ? (
              <div className="space-y-2.5">
                {propertyBuckets.visitedEntries.map(({ item, visitDate }) => (
                  <div key={item.id} className="rounded-2xl border border-line bg-ivory-25 p-3.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/properties/${item.propertyId}`}
                        className="text-sm font-bold text-ink hover:text-navy-700 hover:underline"
                      >
                        {item.property.title}
                      </Link>
                      <div className="flex items-center gap-1.5">
                        <VisitDecisionBadge decision={item.decision} />
                        {item.eventuallyPurchased ? <Badge tone="success">خریداری‌شده</Badge> : null}
                      </div>
                    </div>
                    <p className="text-[11px] text-muted">
                      {item.property.district} · آخرین بازدید: {formatJalaliDateTime(visitDate)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted">هنوز بازدید ملکی ثبت نشده است.</p>
            )}
          </Card>
        </div>
      ) : null}

      {activeTab === "visits" && canViewVisits ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">
              بازدیدهای تکراری به‌عنوان رکورد مستقل ثبت می‌شوند و سابقه قبلی هرگز بازنویسی نمی‌شود.
            </p>
            {canCreateVisit ? (
              <Button
                size="sm"
                icon={Plus}
                onClick={() => {
                  setEditingVisit(null);
                  setVisitModalOpen(true);
                }}
              >
                ثبت جلسه بازدید جدید
              </Button>
            ) : null}
          </div>

          {visits.length ? (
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
                        <p className="text-xs text-muted">
                          مشاور ثبت‌کننده: {visit.agent?.name || "—"}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canEditVisit && !isCancelled ? (
                          <>
                            {visit.status !== "completed" ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={CheckCircle2}
                                disabled={busyId === visit.id}
                                onClick={() => handleCompleteVisit(visit)}
                              >
                                ثبت انجام
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={Pencil}
                              onClick={() => {
                                setEditingVisit(visit);
                                setVisitModalOpen(true);
                              }}
                            >
                              ویرایش
                            </Button>
                          </>
                        ) : null}
                        {canDeleteVisit && !isCancelled ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={XCircle}
                            disabled={busyId === visit.id}
                            onClick={() => handleCancelVisit(visit)}
                          >
                            لغو بازدید
                          </Button>
                        ) : null}
                        {canEditVisit && isCancelled ? (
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
                      <div className="rounded-xl bg-ivory-25 px-3.5 py-2.5 text-xs leading-6 text-ink-soft">
                        <span className="font-bold text-ink">بازخورد کلی: </span>
                        {visit.overallFeedback}
                      </div>
                    ) : null}

                    {hasPrivateNotes && visit.privateNotes ? (
                      <div className="rounded-xl border border-amber-300 bg-amber-50/75 px-3.5 py-2.5 text-xs leading-6 text-amber-950">
                        <span className="inline-flex items-center gap-1 font-bold">
                          <Lock className="size-3.5 text-amber-700" aria-hidden="true" />
                          یادداشت محرمانه داخلی:
                        </span>{" "}
                        {visit.privateNotes}
                      </div>
                    ) : null}

                    <div className="space-y-2.5">
                      {(visit.items || []).map((item) => {
                        const itemHasPrivate = Object.prototype.hasOwnProperty.call(
                          item,
                          "privateNotes",
                        );
                        return (
                          <div
                            key={item.id}
                            className="rounded-2xl border border-line bg-ivory-25 p-4 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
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
                                <VisitDecisionBadge decision={item.decision} />
                                <VisitInterestBadge level={item.interestLevel} />
                                {item.eventuallyPurchased ? (
                                  <Badge tone="success">در نهایت خریداری‌شده</Badge>
                                ) : null}
                              </div>

                              {canCreateFollowup ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  icon={CalendarClock}
                                  onClick={() =>
                                    openFollowupModal({
                                      propertyId: item.propertyId,
                                      visitItemId: item.id,
                                      contextLabel: item.property?.title || "آیتم بازدید",
                                      title: `پیگیری بازدید ${item.property?.title || ""}`.trim(),
                                    })
                                  }
                                >
                                  پیگیری این ملک
                                </Button>
                              ) : null}
                            </div>

                            {item.feedback ? (
                              <p className="text-xs leading-6 text-ink-soft">
                                <span className="font-semibold text-ink">بازخورد: </span>
                                {item.feedback}
                              </p>
                            ) : null}

                            {item.nextStep ? (
                              <p className="text-xs text-navy-800">
                                <span className="font-semibold">گام بعدی: </span>
                                {item.nextStep}
                              </p>
                            ) : null}

                            {itemHasPrivate && item.privateNotes ? (
                              <p className="rounded-xl border border-amber-300 bg-amber-50/75 px-3 py-2 text-xs text-amber-950">
                                <Lock
                                  className="me-1 inline size-3 text-amber-700"
                                  aria-hidden="true"
                                />
                                <strong>یادداشت محرمانه:</strong> {item.privateNotes}
                              </p>
                            ) : null}

                            {item.followups?.length ? (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {item.followups.map((f) => (
                                  <Badge
                                    key={f.id}
                                    tone={f.status === "done" ? "success" : "warning"}
                                  >
                                    {f.title} ({f.status === "done" ? "انجام‌شده" : f.dueDate})
                                  </Badge>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={MapPinCheck}
              title="هنوز بازدید ملکی برای این شخص ثبت نشده است"
              description="با ثبت بازدید، بازخورد هر ملک، میزان علاقه و گام بعدی در پرونده ذخیره می‌شود."
              action={
                canCreateVisit ? (
                  <Button
                    icon={Plus}
                    onClick={() => {
                      setEditingVisit(null);
                      setVisitModalOpen(true);
                    }}
                  >
                    ثبت اولین بازدید
                  </Button>
                ) : null
              }
            />
          )}
        </div>
      ) : null}

      {activeTab === "transactions" && canViewTransactions ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">
              معاملات نهایی‌شده قفل هستند و فقط با مجوز رسمی برگشت معامله و ثبت دلیل قابل بازگردانی‌اند.
            </p>
            {canCreateTransaction ? (
              <Button
                size="sm"
                icon={Plus}
                onClick={() => {
                  setEditingTx(null);
                  setTxModalOpen(true);
                }}
              >
                ثبت معامله جدید
              </Button>
            ) : null}
          </div>

          {allTransactions.length ? (
            <div className="space-y-4">
              {allTransactions.map((tx) => {
                const isCompleted = tx.status === "completed";
                const isPending = tx.status === "pending";
                const hasCommission = Object.prototype.hasOwnProperty.call(tx, "commissionAmount");
                const hasNotes = Object.prototype.hasOwnProperty.call(tx, "notes");
                return (
                  <Card key={tx.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <TransactionStatusBadge
                            status={tx.status}
                            reversed={Boolean(tx.reversedAt)}
                          />
                          <Badge tone="navy">{DEAL_TYPES[tx.dealType]}</Badge>
                          {tx.contractRef ? (
                            <Badge tone="neutral">قرارداد: {tx.contractRef}</Badge>
                          ) : null}
                          {isCompleted ? (
                            <Badge tone="neutral">
                              <Lock className="size-3" aria-hidden="true" />
                              قفل‌شده
                            </Badge>
                          ) : null}
                        </div>
                        <Link
                          href={`/properties/${tx.propertyId}`}
                          className="block text-base font-bold text-ink hover:text-navy-700 hover:underline"
                        >
                          {tx.property?.title || "ملک"}
                        </Link>
                        <p className="text-xs text-muted">
                          تاریخ معامله: {formatJalaliDateTime(tx.transactionDate)} · مشاور:{" "}
                          {tx.agent?.name || "—"}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canEditTransaction && isPending ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={Pencil}
                            onClick={() => {
                              setEditingTx(tx);
                              setTxModalOpen(true);
                            }}
                          >
                            ویرایش
                          </Button>
                        ) : null}
                        {canReverseTransaction && isCompleted ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={Undo2}
                            onClick={() => setReversingTx(tx)}
                          >
                            برگشت معامله
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    <div className="grid gap-2 rounded-2xl border border-line bg-ivory-25 p-3.5 text-xs sm:grid-cols-3">
                      {tx.dealType === "sale" ? (
                        <div>
                          <span className="text-muted">مبلغ نهایی فروش:</span>
                          <p className="mt-0.5 text-sm font-bold text-ink">
                            {formatToman(tx.finalPrice, { compact: false })}
                          </p>
                        </div>
                      ) : (
                        <>
                          <div>
                            <span className="text-muted">ودیعه نهایی:</span>
                            <p className="mt-0.5 text-sm font-bold text-ink">
                              {formatToman(tx.finalDeposit, { compact: false })}
                            </p>
                          </div>
                          <div>
                            <span className="text-muted">اجاره ماهانه نهایی:</span>
                            <p className="mt-0.5 text-sm font-bold text-ink">
                              {formatToman(tx.finalMonthlyRent, { compact: false })}
                            </p>
                          </div>
                        </>
                      )}
                      {hasCommission ? (
                        <div>
                          <span className="inline-flex items-center gap-1 text-amber-800">
                            <Lock className="size-3" aria-hidden="true" />
                            کمیسیون (محرمانه):
                          </span>
                          <p className="mt-0.5 text-sm font-bold text-amber-950">
                            {formatToman(tx.commissionAmount, { compact: false })}
                          </p>
                        </div>
                      ) : null}
                    </div>

                    {hasNotes && tx.notes ? (
                      <div className="rounded-xl border border-amber-300 bg-amber-50/75 px-3.5 py-2.5 text-xs text-amber-950">
                        <Lock className="me-1 inline size-3 text-amber-700" aria-hidden="true" />
                        <strong>یادداشت محرمانه:</strong> {tx.notes}
                      </div>
                    ) : null}

                    {tx.reversalReason ? (
                      <div className="rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
                        <strong>دلیل برگشت معامله:</strong> {tx.reversalReason}
                      </div>
                    ) : null}

                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-muted">طرف‌های معامله</p>
                      <div className="flex flex-wrap gap-2">
                        {(tx.parties || []).map((party) => (
                          <div
                            key={party.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-xs"
                          >
                            <TransactionPartyRoleBadge role={party.role} />
                            <Link
                              href={`/customers/${party.customerId}`}
                              className="font-bold text-ink hover:text-navy-700 hover:underline"
                            >
                              {party.customer?.name || "شخص"}
                            </Link>
                            {party.sharePercent ? (
                              <span className="text-muted">({faNumber(party.sharePercent)}٪)</span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={Handshake}
              title="معامله‌ای برای این شخص ثبت نشده است"
              description="معاملات خرید، فروش یا اجاره با جزئیات طرفین در این بخش نمایش داده می‌شوند."
            />
          )}
        </div>
      ) : null}

      {activeTab === "timeline" ? (
        <PersonTimeline customerId={customer.id} refreshKey={timelineRefresh} />
      ) : null}

      {activeTab === "followups" && canViewFollowups ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            {canCreateFollowup ? (
              <Button size="sm" icon={Plus} onClick={() => openFollowupModal()}>
                ثبت پیگیری جدید
              </Button>
            ) : null}
          </div>
          {followups.length ? (
            <div className="space-y-3">
              {followups.map((fu) => {
                const bucket = getFollowupBucket(fu);
                const bucketMeta = FOLLOWUP_BUCKET_META[bucket];
                const typeMeta = FOLLOWUP_TYPE_META[fu.type];
                const isDone = fu.status === "done";
                return (
                  <Card key={fu.id} className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={bucketMeta.tone} dot>
                          {bucketMeta.label}
                        </Badge>
                        <FollowupPriorityBadge priority={fu.priority} />
                        {typeMeta ? <Badge tone={typeMeta.tone}>{typeMeta.label}</Badge> : null}
                        {fu.visitItem ? <Badge tone="navy">مرتبط با بازدید ملک</Badge> : null}
                      </div>
                      <p className="text-sm font-bold text-ink">{fu.title}</p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                        {fu.property ? (
                          <Link
                            href={`/properties/${fu.property.id}`}
                            className="font-semibold text-navy-800 hover:underline"
                          >
                            ملک: {fu.property.title}
                          </Link>
                        ) : null}
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="size-3.5" aria-hidden="true" />
                          {getFollowupDueLabel(fu)}
                        </span>
                      </div>
                    </div>
                    {canEditFollowup ? (
                      <Button
                        size="sm"
                        variant={isDone ? "secondary" : "primary"}
                        icon={isDone ? RotateCcw : CheckCircle2}
                        disabled={busyId === fu.id}
                        onClick={() => handleToggleFollowupStatus(fu)}
                      >
                        {isDone ? "بازگشایی" : "انجام شد"}
                      </Button>
                    ) : null}
                  </Card>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={CalendarClock}
              title="پیگیری‌ای ثبت نشده است"
              description="برای این شخص یا یکی از املاک بازدیدشده پیگیری ثبت کنید."
            />
          )}
        </div>
      ) : null}

      <EditCustomerModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        customer={customer}
        onUpdated={() => loadProfile()}
      />

      <RecordVisitModal
        open={visitModalOpen}
        onClose={() => {
          setVisitModalOpen(false);
          setEditingVisit(null);
        }}
        visit={editingVisit}
        initialCustomerId={customer.id}
        onSaved={() => loadProfile()}
      />

      <ReopenVisitModal
        open={Boolean(reopeningVisit)}
        onClose={() => setReopeningVisit(null)}
        visit={reopeningVisit}
        onReopened={() => loadProfile()}
      />

      <RecordTransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        transaction={editingTx}
        initialCustomerId={customer.id}
        onSaved={() => loadProfile()}
      />

      <ReverseTransactionModal
        open={Boolean(reversingTx)}
        onClose={() => setReversingTx(null)}
        transaction={reversingTx}
        onReversed={() => loadProfile()}
      />

      <Modal
        open={followupModalOpen}
        onClose={() => {
          if (!followupSubmitting) setFollowupModalOpen(false);
        }}
        title={`ثبت پیگیری برای ${customer.name}`}
        description={followupContextLabel ? `مرتبط با بازدید ملک: ${followupContextLabel}` : undefined}
        size="sm"
      >
        <form onSubmit={handleAddFollowup} className="space-y-4">
          <Input
            label="عنوان پیگیری"
            required
            value={followupTitle}
            onChange={(event) => setFollowupTitle(event.target.value)}
            placeholder="مثلاً تماس برای نهایی کردن تصمیم بازدید"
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
            <Button
              variant="secondary"
              disabled={followupSubmitting}
              onClick={() => setFollowupModalOpen(false)}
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
