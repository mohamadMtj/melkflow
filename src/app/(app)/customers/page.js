"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  ArrowUpLeft,
  ChevronDown,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UsersRound,
} from "lucide-react";
import { DuplicatePhoneWarning } from "@/components/customers/duplicate-phone-warning";
import { PersonRoleBadges } from "@/components/customers/person-role-badges";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Checkbox, Input, NumberInput, Select, Textarea } from "@/components/ui/form";
import { PageLoading } from "@/components/ui/loading-state";
import { Modal } from "@/components/ui/modal";
import { CustomerPriorityBadge, CustomerStatusBadge } from "@/components/ui/status-badge";
import {
  AMENITY_OPTIONS,
  CUSTOMER_PRIORITY_OPTIONS,
  CUSTOMER_SOURCES,
  CUSTOMER_STATUS_OPTIONS,
  DEAL_TYPES,
  DEAL_TYPE_OPTIONS,
  DISTRICTS,
  PERSON_ROLE_OPTIONS,
  PROPERTY_TYPES,
  PROPERTY_TYPE_OPTIONS,
} from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import {
  faNumber,
  formatLocations,
  formatPhone,
  formatRelativeTime,
  getRequirementBudgetLabel,
} from "@/lib/format";
import { getTopPropertyMatches } from "@/lib/matching";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

const PAGE_SIZE = 18;

const SORT_OPTIONS = [
  { value: "recent_contact", label: "جدیدترین تماس" },
  { value: "newest", label: "جدیدترین ثبت" },
  { value: "name_asc", label: "نام (الف تا ی)" },
  { value: "priority_desc", label: "بالاترین اولویت" },
];

const PRIORITY_RANK = { high: 3, medium: 2, low: 1 };

const INITIAL_FORM = {
  name: "",
  phone: "",
  email: "",
  status: "active",
  priority: "medium",
  source: "ثبت دستی",
  roles: [],
  extraPhones: [],
  includeRequirement: true,
  dealType: "sale",
  propertyType: "apartment",
  budgetMax: "",
  depositMax: "",
  monthlyRentMax: "",
  minArea: "",
  minBedrooms: "",
  locations: [],
  mustHave: [],
  note: "",
};

export default function CustomersPage() {
  const { hasPerm } = useAppState();
  const { toast } = useToast();

  const canCreate = hasPerm("customers.create");
  const canViewProperties = hasPerm("properties.view");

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

  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [dealFilter, setDealFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recent_contact");
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState(INITIAL_FORM);
  const [extraPhoneDraft, setExtraPhoneDraft] = useState({ phone: "", label: "" });

  const loadCustomers = useCallback(
    async (page = 1, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setErrorState(null);

      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("pageSize", String(PAGE_SIZE));
      if (query.trim()) params.set("q", query.trim());
      if (roleFilter !== "all") params.set("role", roleFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (priorityFilter !== "all") params.set("priority", priorityFilter);
      if (dealFilter !== "all") params.set("dealType", dealFilter);
      if (showArchived) params.set("archivedOnly", "true");

      const res = await apiFetch(`/api/customers?${params.toString()}`);
      if (!res.ok) {
        setErrorState({ status: res.status, message: res.message });
        if (!append) setCustomers([]);
      } else {
        const nextItems = res.data?.items || [];
        setCustomers((prev) => (append ? [...prev, ...nextItems] : nextItems));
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
    [dealFilter, priorityFilter, query, roleFilter, showArchived, statusFilter],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCustomers(1, false);
    }, 180);
    return () => clearTimeout(timer);
  }, [loadCustomers]);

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

  const sortedCustomers = useMemo(() => {
    const list = [...customers];
    if (sortBy === "name_asc") {
      list.sort((a, b) => (a.name || "").localeCompare(b.name || "", "fa"));
    } else if (sortBy === "priority_desc") {
      list.sort((a, b) => (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0));
    } else if (sortBy === "newest") {
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else {
      list.sort(
        (a, b) => new Date(b.lastContactAt).getTime() - new Date(a.lastContactAt).getTime(),
      );
    }
    return list;
  }, [customers, sortBy]);

  function toggleArrayField(field, value) {
    setForm((prev) => {
      const exists = prev[field].includes(value);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((item) => item !== value) : [...prev[field], value],
      };
    });
  }

  function addDraftExtraPhone() {
    const cleaned = extraPhoneDraft.phone.trim();
    if (cleaned.length < 7) return;
    setForm((prev) => ({
      ...prev,
      extraPhones: [...prev.extraPhones, { phone: cleaned, label: extraPhoneDraft.label.trim() }],
    }));
    setExtraPhoneDraft({ phone: "", label: "" });
  }

  function removeDraftExtraPhone(idx) {
    setForm((prev) => ({
      ...prev,
      extraPhones: prev.extraPhones.filter((_, i) => i !== idx),
    }));
  }

  async function handleCreateCustomer(event) {
    event.preventDefault();
    if (submitting || !form.name.trim() || !form.phone.trim()) return;
    setSubmitting(true);
    setFormError("");

    try {
      const body = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        status: form.status,
        priority: form.priority,
        source: form.source,
        roles: form.roles,
        extraPhones: form.extraPhones,
      };

      if (form.includeRequirement) {
        body.requirements = {
          dealType: form.dealType,
          propertyType: form.propertyType,
          budgetMax: form.dealType === "sale" && form.budgetMax ? Number(form.budgetMax) : null,
          depositMax: form.dealType === "rent" && form.depositMax ? Number(form.depositMax) : null,
          monthlyRentMax:
            form.dealType === "rent" && form.monthlyRentMax ? Number(form.monthlyRentMax) : null,
          locations: form.locations,
          minArea: form.minArea ? Number(form.minArea) : 0,
          minBedrooms: form.minBedrooms ? Number(form.minBedrooms) : 0,
          mustHave: form.mustHave,
          note: form.note.trim(),
        };
      }

      const res = await apiFetch("/api/customers", {
        method: "POST",
        body,
      });

      if (!res.ok) {
        setFormError(res.message);
        toast({ title: "ثبت شخص ممکن نشد", description: res.message, tone: "error" });
        return;
      }

      setModalOpen(false);
      setForm(INITIAL_FORM);
      setExtraPhoneDraft({ phone: "", label: "" });
      setShowArchived(false);
      const hasDup = (res.data?.duplicateWarning || []).length > 0;
      toast({
        title: "پرونده جدید ثبت شد",
        description: hasDup
          ? `«${res.data.customer.name}» ثبت شد. توجه: شماره مشابهی در سیستم وجود دارد.`
          : `پرونده «${res.data.customer.name}» در پایگاه داده ذخیره شد.`,
        tone: hasDup ? "info" : "success",
      });
      loadCustomers(1, false);
    } finally {
      setSubmitting(false);
    }
  }

  if (errorState?.status === 403) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="دسترسی به فهرست افراد و مشتریان مجاز نیست"
        description={errorState.message}
        action={
          <Button href="/dashboard" variant="secondary">
            بازگشت به داشبورد
          </Button>
        }
      />
    );
  }

  const remainingCount = Math.max(0, pagination.total - customers.length);
  const hasFilters =
    query ||
    roleFilter !== "all" ||
    statusFilter !== "all" ||
    priorityFilter !== "all" ||
    dealFilter !== "all";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="مدیریت افراد و مشتریان (People CRM)"
        title="افراد و مشتریان"
        description="هر شخص یک پرونده واحد دارد و می‌تواند همزمان خریدار، فروشنده یا مستأجر باشد."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={showArchived ? "primary" : "secondary"}
              icon={Archive}
              onClick={() => setShowArchived((prev) => !prev)}
            >
              {showArchived ? "نمایش پرونده‌های فعال" : "بایگانی"}
            </Button>
            {canCreate ? (
              <Button icon={Plus} onClick={() => setModalOpen(true)}>
                افزودن شخص
              </Button>
            ) : null}
          </div>
        }
      />

      <Card className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRoleFilter("all")}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
              roleFilter === "all"
                ? "border-navy-800 bg-navy-800 text-white"
                : "border-line bg-white text-ink-soft hover:bg-ivory-50"
            }`}
          >
            همه نقش‌ها
          </button>
          {PERSON_ROLE_OPTIONS.map((roleOpt) => (
            <button
              key={roleOpt.value}
              type="button"
              onClick={() => setRoleFilter(roleOpt.value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                roleFilter === roleOpt.value
                  ? "border-navy-800 bg-navy-800 text-white"
                  : "border-line bg-white text-ink-soft hover:bg-ivory-50"
              }`}
            >
              {roleOpt.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="sm:col-span-2 lg:col-span-4">
            <Input
              icon={Search}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="جستجو بر اساس نام یا شماره تماس..."
              aria-label="جستجو در افراد و مشتریان"
            />
          </div>
          <div className="lg:col-span-2">
            <Select
              aria-label="وضعیت پرونده"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: "all", label: "همه وضعیت‌ها" },
                ...CUSTOMER_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
              ]}
            />
          </div>
          <div className="lg:col-span-2">
            <Select
              aria-label="اولویت"
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value)}
              options={[
                { value: "all", label: "همه اولویت‌ها" },
                ...CUSTOMER_PRIORITY_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
              ]}
            />
          </div>
          <div className="lg:col-span-2">
            <Select
              aria-label="نوع معامله نیازمندی"
              value={dealFilter}
              onChange={(event) => setDealFilter(event.target.value)}
              options={[{ value: "all", label: "همه معاملات" }, ...DEAL_TYPE_OPTIONS]}
            />
          </div>
          <div className="lg:col-span-2">
            <Select
              aria-label="مرتب‌سازی موارد بارگذاری‌شده"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              options={SORT_OPTIONS}
            />
          </div>
        </div>
      </Card>

      {loading ? (
        <PageLoading label="در حال دریافت فهرست افراد..." />
      ) : errorState ? (
        <EmptyState
          icon={AlertCircle}
          title="دریافت فهرست ممکن نشد"
          description={errorState.message}
          action={
            <Button variant="secondary" icon={RefreshCw} onClick={() => loadCustomers(1, false)}>
              تلاش مجدد
            </Button>
          }
        />
      ) : sortedCustomers.length ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>
              نمایش {faNumber(sortedCustomers.length)} از {faNumber(pagination.total)} پرونده
            </span>
            <span>مرتب‌سازی روی موارد بارگذاری‌شده اعمال می‌شود</span>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sortedCustomers.map((customer) => {
              const matches =
                properties.length && customer.requirements
                  ? getTopPropertyMatches(properties, customer, {
                      activeOnly: true,
                      limit: 3,
                    })
                  : [];
              const goodMatches = matches.filter((entry) => entry.match.score >= 70).length;
              const extraPhoneCount = customer.extraPhones?.length || 0;
              const reqCount = customer.requirementsList?.length || 0;

              return (
                <Card
                  key={customer.id}
                  className="flex flex-col justify-between p-5 transition-all duration-200 hover:border-navy-200 hover:shadow-pop"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={customer.name} size="md" />
                        <div className="min-w-0">
                          <Link
                            href={`/customers/${customer.id}`}
                            className="block truncate text-base font-bold text-ink hover:text-navy-700 hover:underline"
                          >
                            {customer.name}
                          </Link>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                            <span className="inline-flex items-center gap-1" dir="ltr">
                              <Phone className="size-3" aria-hidden="true" />
                              {formatPhone(customer.phone)}
                            </span>
                            {extraPhoneCount > 0 ? (
                              <span className="text-[10px] font-semibold text-navy-700">
                                (+{faNumber(extraPhoneCount)} شماره)
                              </span>
                            ) : null}
                          </p>
                        </div>
                      </div>
                      <CustomerPriorityBadge priority={customer.priority} />
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CustomerStatusBadge status={customer.status} />
                        {customer.archivedAt ? <Badge tone="neutral">بایگانی‌شده</Badge> : null}
                        {customer.requirements ? (
                          <>
                            <Badge tone="navy">
                              {DEAL_TYPES[customer.requirements.dealType] || "—"}
                            </Badge>
                            <Badge tone="neutral">
                              {PROPERTY_TYPES[customer.requirements.propertyType] || "—"}
                            </Badge>
                          </>
                        ) : null}
                        {reqCount > 1 ? (
                          <Badge tone="neutral">{faNumber(reqCount)} نیاز</Badge>
                        ) : null}
                      </div>
                      <PersonRoleBadges roles={customer.roles} showProvenance />
                    </div>

                    {customer.requirements ? (
                      <div className="space-y-2 rounded-2xl border border-line bg-ivory-25 p-3.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted">بودجه نیاز اصلی:</span>
                          <span className="font-bold text-ink">
                            {getRequirementBudgetLabel(customer.requirements)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1 text-muted">
                            <MapPin className="size-3.5" aria-hidden="true" />
                            مناطق:
                          </span>
                          <span className="truncate font-medium text-ink-soft">
                            {formatLocations(customer.requirements.locations)}
                          </span>
                        </div>
                        {customer.requirements.minArea ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted">حداقل متراژ:</span>
                            <span className="font-medium text-ink-soft">
                              {faNumber(customer.requirements.minArea)} متر
                            </span>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3.5 text-xs">
                    <div className="text-muted">
                      <span>{customer.agent?.name?.split(" ")[0] || "بدون مشاور"}</span>
                      <span className="mx-1.5">·</span>
                      <span>آخرین تماس {formatRelativeTime(customer.lastContactAt)}</span>
                    </div>
                    <Link
                      href={`/customers/${customer.id}`}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-bold text-navy-800 hover:underline"
                    >
                      {goodMatches > 0 ? `${faNumber(goodMatches)} تطابق` : "مشاهده پرونده"}
                      <ArrowUpLeft className="size-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>

          {remainingCount > 0 ? (
            <div className="flex justify-center pt-1">
              <Button
                variant="secondary"
                icon={ChevronDown}
                disabled={loadingMore}
                onClick={() => loadCustomers(pagination.page + 1, true)}
              >
                {loadingMore
                  ? "در حال بارگذاری..."
                  : `نمایش ${faNumber(Math.min(PAGE_SIZE, remainingCount))} پرونده بیشتر`}
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <EmptyState
          icon={UsersRound}
          title={showArchived ? "پرونده بایگانی‌شده‌ای وجود ندارد" : "شخصی با این فیلترها پیدا نشد"}
          description={
            showArchived
              ? "پرونده‌های بایگانی‌شده با حفظ تاریخچه در این بخش نمایش داده می‌شوند."
              : "عبارت جستجو یا فیلترها را تغییر دهید یا پرونده جدیدی ثبت کنید."
          }
          action={
            showArchived ? (
              <Button variant="secondary" onClick={() => setShowArchived(false)}>
                بازگشت به پرونده‌های فعال
              </Button>
            ) : hasFilters ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setRoleFilter("all");
                  setStatusFilter("all");
                  setPriorityFilter("all");
                  setDealFilter("all");
                }}
              >
                پاک کردن فیلترها
              </Button>
            ) : canCreate ? (
              <Button icon={Plus} onClick={() => setModalOpen(true)}>
                افزودن اولین شخص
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
        title="افزودن شخص جدید"
        description="مشخصات تماس، نقش‌ها و در صورت نیاز معیار جستجو را ثبت کنید."
        size="lg"
      >
        <form onSubmit={handleCreateCustomer} className="space-y-5">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="نام و نام خانوادگی"
              required
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="مثلاً سارا محمدی"
            />
            <Input
              label="شماره تماس اصلی"
              required
              dir="ltr"
              value={form.phone}
              onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
              placeholder="09121234567"
            />
          </div>

          <DuplicatePhoneWarning phone={form.phone} enabled={modalOpen} />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="ایمیل"
              optional
              type="email"
              dir="ltr"
              value={form.email}
              onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
              placeholder="name@example.com"
            />
            <Select
              label="منبع آشنایی"
              value={form.source}
              onChange={(event) => setForm((prev) => ({ ...prev, source: event.target.value }))}
              options={CUSTOMER_SOURCES.map((source) => ({ value: source, label: source }))}
            />
            <Select
              label="وضعیت"
              value={form.status}
              onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
              options={CUSTOMER_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
            <Select
              label="اولویت"
              value={form.priority}
              onChange={(event) => setForm((prev) => ({ ...prev, priority: event.target.value }))}
              options={CUSTOMER_PRIORITY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
          </div>

          <div className="space-y-2.5 border-t border-line pt-4">
            <p className="text-sm font-bold text-ink">نقش‌های شخص</p>
            <div className="flex flex-wrap gap-3">
              {PERSON_ROLE_OPTIONS.map((roleOpt) => (
                <Checkbox
                  key={roleOpt.value}
                  label={roleOpt.label}
                  checked={form.roles.includes(roleOpt.value)}
                  onChange={() => toggleArrayField("roles", roleOpt.value)}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2.5 border-t border-line pt-4">
            <p className="text-sm font-bold text-ink">شماره‌های تماس اضافی (اختیاری)</p>
            {form.extraPhones.length > 0 ? (
              <ul className="space-y-1.5">
                {form.extraPhones.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-center justify-between rounded-xl border border-line bg-ivory-25 px-3 py-1.5 text-xs"
                  >
                    <span className="flex items-center gap-2">
                      <span dir="ltr" className="font-bold">
                        {formatPhone(item.phone)}
                      </span>
                      {item.label ? <Badge tone="neutral">{item.label}</Badge> : null}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeDraftExtraPhone(idx)}
                      className="rounded p-1 text-muted hover:text-danger"
                      aria-label="حذف شماره اضافی"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="grid gap-2 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <Input
                  dir="ltr"
                  value={extraPhoneDraft.phone}
                  onChange={(e) => setExtraPhoneDraft((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="شماره دوم..."
                  aria-label="شماره اضافی"
                />
              </div>
              <div className="sm:col-span-5">
                <Input
                  value={extraPhoneDraft.label}
                  onChange={(e) => setExtraPhoneDraft((p) => ({ ...p, label: e.target.value }))}
                  placeholder="برچسب (مثلاً محل کار)"
                  aria-label="برچسب شماره اضافی"
                />
              </div>
              <div className="sm:col-span-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-11 w-full"
                  disabled={extraPhoneDraft.phone.trim().length < 7}
                  onClick={addDraftExtraPhone}
                >
                  افزودن
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-4 border-t border-line pt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-ink">نیازهای ملکی</h3>
              <Checkbox
                label="ثبت نیاز ملکی همزمان"
                checked={form.includeRequirement}
                onChange={(checked) => setForm((prev) => ({ ...prev, includeRequirement: checked }))}
              />
            </div>

            {form.includeRequirement ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    label="نوع معامله"
                    value={form.dealType}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, dealType: event.target.value }))
                    }
                    options={DEAL_TYPE_OPTIONS}
                  />
                  <Select
                    label="نوع ملک"
                    value={form.propertyType}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, propertyType: event.target.value }))
                    }
                    options={PROPERTY_TYPE_OPTIONS}
                  />
                  {form.dealType === "sale" ? (
                    <NumberInput
                      label="سقف بودجه (تومان)"
                      optional
                      value={form.budgetMax}
                      onChange={(value) => setForm((prev) => ({ ...prev, budgetMax: value }))}
                      placeholder="مثلاً 13000000000"
                    />
                  ) : (
                    <>
                      <NumberInput
                        label="حداکثر ودیعه (تومان)"
                        optional
                        value={form.depositMax}
                        onChange={(value) => setForm((prev) => ({ ...prev, depositMax: value }))}
                      />
                      <NumberInput
                        label="حداکثر اجاره ماهانه (تومان)"
                        optional
                        value={form.monthlyRentMax}
                        onChange={(value) =>
                          setForm((prev) => ({ ...prev, monthlyRentMax: value }))
                        }
                      />
                    </>
                  )}
                  <NumberInput
                    label="حداقل متراژ (متر)"
                    optional
                    value={form.minArea}
                    onChange={(value) => setForm((prev) => ({ ...prev, minArea: value }))}
                  />
                  <NumberInput
                    label="حداقل اتاق خواب"
                    optional
                    value={form.minBedrooms}
                    onChange={(value) => setForm((prev) => ({ ...prev, minBedrooms: value }))}
                  />
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold text-ink-soft">مناطق مورد نظر</p>
                  <div className="flex flex-wrap gap-2">
                    {DISTRICTS.map((district) => {
                      const selected = form.locations.includes(district);
                      return (
                        <button
                          key={district}
                          type="button"
                          onClick={() => toggleArrayField("locations", district)}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                            selected
                              ? "border-navy-800 bg-navy-800 text-white"
                              : "border-line bg-white text-ink-soft hover:bg-ivory-50"
                          }`}
                        >
                          {district}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold text-ink-soft">امکانات ضروری</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {AMENITY_OPTIONS.slice(0, 6).map((amenity) => (
                      <Checkbox
                        key={amenity}
                        label={amenity}
                        checked={form.mustHave.includes(amenity)}
                        onChange={() => toggleArrayField("mustHave", amenity)}
                      />
                    ))}
                  </div>
                </div>

                <Textarea
                  label="یادداشت نیازها"
                  optional
                  rows={2}
                  value={form.note}
                  onChange={(event) => setForm((prev) => ({ ...prev, note: event.target.value }))}
                  placeholder="ترجیحات زمانی، نورگیری، طبقه..."
                />
              </>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="secondary" disabled={submitting} onClick={() => setModalOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "در حال ثبت..." : "ثبت شخص"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
