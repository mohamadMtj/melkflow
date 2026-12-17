"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpLeft,
  MapPin,
  Phone,
  Plus,
  Search,
  UsersRound,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Checkbox, Input, NumberInput, Select, Textarea } from "@/components/ui/form";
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
  PROPERTY_TYPES,
  PROPERTY_TYPE_OPTIONS,
} from "@/data/constants";
import {
  faNumber,
  formatLocations,
  formatPhone,
  formatRelativeTime,
  getRequirementBudgetLabel,
  normalizeText,
} from "@/lib/format";
import { getTopPropertyMatches } from "@/lib/matching";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

const INITIAL_FORM = {
  name: "",
  phone: "",
  email: "",
  status: "active",
  priority: "medium",
  source: "ثبت دستی",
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
  const { customers, properties, team, addCustomer } = useAppState();
  const { toast } = useToast();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [dealFilter, setDealFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);

  const filteredCustomers = useMemo(() => {
    const normalizedQuery = normalizeText(query);
    return customers.filter((customer) => {
      if (statusFilter !== "all" && customer.status !== statusFilter) return false;
      if (priorityFilter !== "all" && customer.priority !== priorityFilter) return false;
      if (dealFilter !== "all" && customer.requirements?.dealType !== dealFilter) return false;
      if (!normalizedQuery) return true;
      const haystack = normalizeText(
        [
          customer.name,
          customer.phone,
          customer.email,
          ...(customer.requirements?.locations || []),
          customer.requirements?.note,
        ].join(" "),
      );
      return haystack.includes(normalizedQuery);
    });
  }, [customers, dealFilter, priorityFilter, query, statusFilter]);

  function toggleArrayField(field, value) {
    setForm((prev) => {
      const exists = prev[field].includes(value);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((item) => item !== value) : [...prev[field], value],
      };
    });
  }

  function handleCreateCustomer(event) {
    event.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) return;

    const created = addCustomer({
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      status: form.status,
      priority: form.priority,
      source: form.source,
      requirements: {
        dealType: form.dealType,
        propertyType: form.propertyType,
        budgetMax: form.dealType === "sale" ? form.budgetMax : null,
        depositMax: form.dealType === "rent" ? form.depositMax : null,
        monthlyRentMax: form.dealType === "rent" ? form.monthlyRentMax : null,
        locations: form.locations,
        minArea: form.minArea || 0,
        minBedrooms: form.minBedrooms || 0,
        mustHave: form.mustHave,
        note: form.note.trim(),
      },
    });

    setModalOpen(false);
    setForm(INITIAL_FORM);
    toast({
      title: "مشتری جدید ثبت شد",
      description: `پرونده «${created.name}» به فهرست مشتریان اضافه شد.`,
      tone: "success",
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="مدیریت مشتریان (CRM)"
        title="مشتریان و متقاضیان"
        description="نیازها، بودجه و سابقه تعاملات هر مشتری را یکجا مدیریت کنید و بهترین فایل‌ها را پیشنهاد دهید."
        actions={
          <Button icon={Plus} onClick={() => setModalOpen(true)}>
            افزودن مشتری
          </Button>
        }
      />

      <Card className="p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <Input
              icon={Search}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="جستجو بر اساس نام، شماره تماس یا محله..."
              aria-label="جستجو در مشتریان"
            />
          </div>
          <div className="md:col-span-2">
            <Select
              aria-label="وضعیت مشتری"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: "all", label: "همه وضعیت‌ها" },
                ...CUSTOMER_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              aria-label="اولویت مشتری"
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value)}
              options={[
                { value: "all", label: "همه اولویت‌ها" },
                ...CUSTOMER_PRIORITY_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
              ]}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              aria-label="نوع معامله"
              value={dealFilter}
              onChange={(event) => setDealFilter(event.target.value)}
              options={[
                { value: "all", label: "همه معاملات" },
                ...DEAL_TYPE_OPTIONS,
              ]}
            />
          </div>
        </div>
      </Card>

      {filteredCustomers.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredCustomers.map((customer) => {
            const agent = team.find((member) => member.id === customer.agentId);
            const matches = getTopPropertyMatches(properties, customer, {
              activeOnly: true,
              limit: 3,
            });
            const goodMatches = matches.filter((entry) => entry.match.score >= 70).length;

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
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted" dir="ltr">
                          <Phone className="size-3" aria-hidden="true" />
                          {formatPhone(customer.phone)}
                        </p>
                      </div>
                    </div>
                    <CustomerPriorityBadge priority={customer.priority} />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <CustomerStatusBadge status={customer.status} />
                    <Badge tone="navy">
                      {DEAL_TYPES[customer.requirements?.dealType] || "—"}
                    </Badge>
                    <Badge tone="neutral">
                      {PROPERTY_TYPES[customer.requirements?.propertyType] || "—"}
                    </Badge>
                  </div>

                  <div className="space-y-2 rounded-2xl border border-line bg-ivory-25 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted">بودجه:</span>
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
                        {formatLocations(customer.requirements?.locations)}
                      </span>
                    </div>
                    {customer.requirements?.minArea ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted">حداقل متراژ:</span>
                        <span className="font-medium text-ink-soft">
                          {faNumber(customer.requirements.minArea)} متر
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3.5 text-xs">
                  <div className="text-muted">
                    <span>{agent?.name?.split(" ")[0] || "مشاور"}</span>
                    <span className="mx-1.5">·</span>
                    <span>آخرین تماس {formatRelativeTime(customer.lastContact)}</span>
                  </div>
                  <Link
                    href={`/customers/${customer.id}`}
                    className="inline-flex items-center gap-1 font-bold text-navy-800 hover:underline"
                  >
                    {goodMatches > 0 ? `${faNumber(goodMatches)} تطابق` : "مشاهده پرونده"}
                    <ArrowUpLeft className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={UsersRound}
          title="مشتری‌ای با این فیلترها پیدا نشد"
          description="عبارت جستجو یا فیلترها را تغییر دهید یا مشتری جدیدی ثبت کنید."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
                setPriorityFilter("all");
                setDealFilter("all");
              }}
            >
              پاک کردن فیلترها
            </Button>
          }
        />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="افزودن مشتری جدید"
        description="مشخصات تماس و نیازهای ملکی متقاضی را ثبت کنید."
        size="lg"
      >
        <form onSubmit={handleCreateCustomer} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="نام و نام خانوادگی"
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="مثلاً سارا محمدی"
            />
            <Input
              label="شماره تماس"
              required
              dir="ltr"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              placeholder="09123456789"
            />
            <Select
              label="وضعیت پرونده"
              value={form.status}
              onChange={(event) => setForm({ ...form, status: event.target.value })}
              options={CUSTOMER_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
            <Select
              label="اولویت"
              value={form.priority}
              onChange={(event) => setForm({ ...form, priority: event.target.value })}
              options={CUSTOMER_PRIORITY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
            <Select
              label="نحوه آشنایی"
              value={form.source}
              onChange={(event) => setForm({ ...form, source: event.target.value })}
              options={CUSTOMER_SOURCES.map((s) => ({ value: s, label: s }))}
            />
            <Select
              label="نوع معامله مورد نظر"
              value={form.dealType}
              onChange={(event) => setForm({ ...form, dealType: event.target.value })}
              options={DEAL_TYPE_OPTIONS}
            />
            <Select
              label="نوع ملک مورد نظر"
              value={form.propertyType}
              onChange={(event) => setForm({ ...form, propertyType: event.target.value })}
              options={PROPERTY_TYPE_OPTIONS}
            />
            <NumberInput
              label="حداقل متراژ (متر)"
              value={form.minArea}
              onChange={(val) => setForm({ ...form, minArea: val })}
              placeholder="مثلاً ۱۲۰"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {form.dealType === "sale" ? (
              <NumberInput
                label="حداکثر بودجه خرید (تومان)"
                value={form.budgetMax}
                onChange={(val) => setForm({ ...form, budgetMax: val })}
                placeholder="مثلاً ۱۵٬۰۰۰٬۰۰۰٬۰۰۰"
              />
            ) : (
              <>
                <NumberInput
                  label="حداکثر ودیعه (تومان)"
                  value={form.depositMax}
                  onChange={(val) => setForm({ ...form, depositMax: val })}
                  placeholder="مثلاً ۱٬۵۰۰٬۰۰۰٬۰۰۰"
                />
                <NumberInput
                  label="حداکثر اجاره ماهانه (تومان)"
                  value={form.monthlyRentMax}
                  onChange={(val) => setForm({ ...form, monthlyRentMax: val })}
                  placeholder="مثلاً ۳۰٬۰۰۰٬۰۰۰"
                />
              </>
            )}
            <NumberInput
              label="حداقل تعداد اتاق"
              value={form.minBedrooms}
              onChange={(val) => setForm({ ...form, minBedrooms: val })}
              placeholder="مثلاً ۲"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink-soft">مناطق مورد نظر</p>
            <div className="flex flex-wrap gap-2">
              {DISTRICTS.slice(0, 10).map((district) => {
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

          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink-soft">امکانات ضروری</p>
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
            label="یادداشت نیازهای مشتری"
            optional
            rows={2}
            value={form.note}
            onChange={(event) => setForm({ ...form, note: event.target.value })}
            placeholder="توضیحات تکمیلی درباره طبقه، نورگیری یا شرایط پرداخت..."
          />

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              انصراف
            </Button>
            <Button type="submit">ثبت مشتری</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
