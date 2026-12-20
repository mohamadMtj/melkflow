"use client";

import { useState } from "react";
import { Check, MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Input, NumberInput, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  AMENITY_OPTIONS,
  DEAL_TYPES,
  DEAL_TYPE_OPTIONS,
  DISTRICTS,
  PROPERTY_TYPES,
  PROPERTY_TYPE_OPTIONS,
} from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { faNumber, formatLocations, getRequirementBudgetLabel } from "@/lib/format";
import { useToast } from "@/providers/toast-provider";

const EMPTY_REQ = {
  title: "",
  isPrimary: false,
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

export function RequirementsSection({ customerId, requirementsList = [], canEdit = false, onChanged }) {
  const { toast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReq, setEditingReq] = useState(null);
  const [form, setForm] = useState(EMPTY_REQ);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  function openCreate() {
    setEditingReq(null);
    setForm({ ...EMPTY_REQ, isPrimary: requirementsList.length === 0 });
    setError("");
    setModalOpen(true);
  }

  function openEdit(req) {
    setEditingReq(req);
    setForm({
      title: req.title || "",
      isPrimary: Boolean(req.isPrimary),
      dealType: req.dealType || "sale",
      propertyType: req.propertyType || "apartment",
      budgetMax: req.budgetMax ?? "",
      depositMax: req.depositMax ?? "",
      monthlyRentMax: req.monthlyRentMax ?? "",
      minArea: req.minArea || "",
      minBedrooms: req.minBedrooms || "",
      locations: Array.isArray(req.locations) ? req.locations : [],
      mustHave: Array.isArray(req.mustHave) ? req.mustHave : [],
      note: req.note || "",
    });
    setError("");
    setModalOpen(true);
  }

  function toggleArray(field, value) {
    setForm((prev) => {
      const exists = prev[field].includes(value);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((i) => i !== value) : [...prev[field], value],
      };
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");

    const body = {
      title: form.title.trim(),
      isPrimary: Boolean(form.isPrimary),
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

    try {
      const res = editingReq
        ? await apiFetch(`/api/customers/${customerId}/requirements/${editingReq.id}`, {
            method: "PATCH",
            body,
          })
        : await apiFetch(`/api/customers/${customerId}/requirements`, {
            method: "POST",
            body,
          });

      if (!res.ok) {
        setError(res.message);
        toast({ title: "ذخیره نیازمندی ممکن نشد", description: res.message, tone: "error" });
        return;
      }

      toast({
        title: editingReq ? "نیازمندی به‌روزرسانی شد" : "نیازمندی جدید اضافه شد",
        tone: "success",
      });
      setModalOpen(false);
      onChanged?.();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetPrimary(req) {
    if (busyId || req.isPrimary) return;
    setBusyId(req.id);
    try {
      const res = await apiFetch(`/api/customers/${customerId}/requirements/${req.id}`, {
        method: "PATCH",
        body: { isPrimary: true },
      });
      if (!res.ok) {
        toast({ title: "تغییر نیازمندی اصلی ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({ title: "نیازمندی اصلی تغییر کرد", tone: "success" });
      onChanged?.();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(req) {
    if (busyId) return;
    setBusyId(req.id);
    try {
      const res = await apiFetch(`/api/customers/${customerId}/requirements/${req.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast({ title: "حذف نیازمندی ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({ title: "نیازمندی حذف شد", tone: "success" });
      onChanged?.();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div>
            <CardTitle>نیازها و معیارهای جستجو</CardTitle>
            <CardDescription>
              هر شخص می‌تواند چند نیاز مستقل (مثلاً خرید زمین و اجاره آپارتمان) داشته باشد.
            </CardDescription>
          </div>
          {canEdit ? (
            <Button size="sm" variant="secondary" icon={Plus} onClick={openCreate}>
              افزودن نیاز
            </Button>
          ) : null}
        </div>
      </CardHeader>

      {requirementsList.length > 0 ? (
        <div className="space-y-3">
          {requirementsList.map((req) => (
            <div
              key={req.id}
              className={`rounded-2xl border p-4 space-y-2.5 ${
                req.isPrimary
                  ? "border-amber-300/80 bg-amber-50/30"
                  : "border-line bg-ivory-25"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {req.isPrimary ? (
                    <Badge tone="warning">
                      <Star className="size-3" aria-hidden="true" />
                      نیاز اصلی
                    </Badge>
                  ) : null}
                  <Badge tone="navy">{DEAL_TYPES[req.dealType] || req.dealType}</Badge>
                  <Badge tone="neutral">{PROPERTY_TYPES[req.propertyType] || req.propertyType}</Badge>
                  {req.title ? (
                    <span className="text-xs font-bold text-ink">{req.title}</span>
                  ) : null}
                </div>
                {canEdit ? (
                  <div className="flex items-center gap-1">
                    {!req.isPrimary ? (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleSetPrimary(req)}
                        className="rounded-lg px-2 py-1 text-[11px] font-semibold text-navy-700 hover:bg-navy-50"
                        title="تنظیم به‌عنوان نیاز اصلی"
                      >
                        انتخاب اصلی
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => openEdit(req)}
                      className="rounded-lg p-1.5 text-muted hover:bg-ivory-100 hover:text-ink"
                      aria-label="ویرایش نیازمندی"
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => handleDelete(req)}
                      className="rounded-lg p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
                      aria-label="حذف نیازمندی"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="grid gap-1.5 text-xs sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">بودجه:</span>
                  <span className="font-bold text-ink">
                    {getRequirementBudgetLabel(req, { compact: false })}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 text-muted">
                    <MapPin className="size-3" aria-hidden="true" />
                    مناطق:
                  </span>
                  <span className="font-medium text-ink-soft">
                    {formatLocations(req.locations, { max: 3 })}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">حداقل متراژ / خواب:</span>
                  <span className="font-medium text-ink-soft">
                    {req.minArea ? `${faNumber(req.minArea)} متر` : "نامشخص"} ·{" "}
                    {req.minBedrooms ? `${faNumber(req.minBedrooms)}+ خواب` : "فرقی ندارد"}
                  </span>
                </div>
              </div>

              {req.mustHave?.length ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {req.mustHave.map((feature) => (
                    <Badge key={feature} tone="neutral">
                      <Check className="size-3 text-success" aria-hidden="true" />
                      {feature}
                    </Badge>
                  ))}
                </div>
              ) : null}

              {req.note ? (
                <p className="rounded-xl bg-white/80 px-3 py-2 text-xs leading-6 text-ink-soft">
                  {req.note}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted">هنوز معیار جستجویی برای این شخص ثبت نشده است.</p>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!submitting) setModalOpen(false);
        }}
        title={editingReq ? "ویرایش نیازمندی" : "افزودن نیازمندی جدید"}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
            >
              {error}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="عنوان کوتاه نیاز"
              optional
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="مثلاً آپارتمان مسکونی غرب تهران"
            />
            <div className="flex items-end pb-2">
              <Checkbox
                label="تنظیم به‌عنوان نیازمندی اصلی (برای تطبیق هوشمند)"
                checked={form.isPrimary}
                onChange={(checked) => setForm((p) => ({ ...p, isPrimary: checked }))}
              />
            </div>
            <Select
              label="نوع معامله"
              value={form.dealType}
              onChange={(e) => setForm((p) => ({ ...p, dealType: e.target.value }))}
              options={DEAL_TYPE_OPTIONS}
            />
            <Select
              label="نوع ملک"
              value={form.propertyType}
              onChange={(e) => setForm((p) => ({ ...p, propertyType: e.target.value }))}
              options={PROPERTY_TYPE_OPTIONS}
            />
            {form.dealType === "sale" ? (
              <NumberInput
                label="سقف بودجه (تومان)"
                optional
                value={form.budgetMax}
                onChange={(val) => setForm((p) => ({ ...p, budgetMax: val }))}
              />
            ) : (
              <>
                <NumberInput
                  label="حداکثر ودیعه (تومان)"
                  optional
                  value={form.depositMax}
                  onChange={(val) => setForm((p) => ({ ...p, depositMax: val }))}
                />
                <NumberInput
                  label="حداکثر اجاره ماهانه (تومان)"
                  optional
                  value={form.monthlyRentMax}
                  onChange={(val) => setForm((p) => ({ ...p, monthlyRentMax: val }))}
                />
              </>
            )}
            <NumberInput
              label="حداقل متراژ (متر)"
              optional
              value={form.minArea}
              onChange={(val) => setForm((p) => ({ ...p, minArea: val }))}
            />
            <NumberInput
              label="حداقل اتاق خواب"
              optional
              value={form.minBedrooms}
              onChange={(val) => setForm((p) => ({ ...p, minBedrooms: val }))}
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-ink-soft">مناطق مورد نظر</p>
            <div className="flex flex-wrap gap-1.5">
              {DISTRICTS.map((district) => {
                const selected = form.locations.includes(district);
                return (
                  <button
                    key={district}
                    type="button"
                    onClick={() => toggleArray("locations", district)}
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
              {AMENITY_OPTIONS.slice(0, 9).map((amenity) => (
                <Checkbox
                  key={amenity}
                  label={amenity}
                  checked={form.mustHave.includes(amenity)}
                  onChange={() => toggleArray("mustHave", amenity)}
                />
              ))}
            </div>
          </div>

          <Textarea
            label="یادداشت"
            optional
            rows={2}
            value={form.note}
            onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
          />

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="secondary" disabled={submitting} onClick={() => setModalOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "در حال ذخیره..." : "ذخیره نیازمندی"}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
