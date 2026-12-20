"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, KeyRound, Lock, Pencil, Phone, Plus, ShieldCheck, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Input, NumberInput, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { PropertyRelationshipBadge } from "@/components/ui/status-badge";
import { PROPERTY_RELATIONSHIP_OPTIONS } from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { faNumber, formatJalaliDateTime, formatPhone } from "@/lib/format";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

const EMPTY_FORM = {
  customerId: "",
  relationshipType: "legal_owner",
  sharePercent: "",
  isPrimary: false,
  startedAt: "",
  notes: "",
};

export function PropertyOwnersCard({ propertyId }) {
  const { hasPerm } = useAppState();
  const { toast } = useToast();

  const canViewOwners = hasPerm("properties.owners.view");
  const canManageOwners = hasPerm("properties.owners.manage");
  const canViewCustomers = hasPerm("customers.view");

  const [relationships, setRelationships] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [showEnded, setShowEnded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [endingId, setEndingId] = useState(null);

  const loadRelationships = useCallback(async () => {
    if (!canViewOwners) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const res = await apiFetch(
      `/api/properties/${propertyId}/owners?includeEnded=true`,
    );
    if (!res.ok) {
      setError(res.message);
      setRelationships([]);
    } else {
      setRelationships(res.data?.items || []);
    }
    setLoading(false);
  }, [canViewOwners, propertyId]);

  useEffect(() => {
    queueMicrotask(() => {
      loadRelationships();
    });
  }, [loadRelationships]);

  useEffect(() => {
    if (!canManageOwners || !canViewCustomers || !modalOpen || editing) return;
    let active = true;
    apiFetch("/api/customers?pageSize=100").then((res) => {
      if (active && res.ok) setCustomers(res.data?.items || []);
    });
    return () => {
      active = false;
    };
  }, [canManageOwners, canViewCustomers, editing, modalOpen]);

  if (!canViewOwners) return null;

  const activeItems = relationships.filter((r) => r.isActive);
  const endedItems = relationships.filter((r) => !r.isActive);
  const visibleItems = showEnded ? relationships : activeItems;

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(rel) {
    setEditing(rel);
    setForm({
      customerId: rel.customerId,
      relationshipType: rel.relationshipType,
      sharePercent: rel.sharePercent ?? "",
      isPrimary: Boolean(rel.isPrimary),
      startedAt: "",
      notes: rel.notes || "",
    });
    setFormError("");
    setModalOpen(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    if (!editing && !form.customerId) {
      setFormError("انتخاب شخص الزامی است.");
      return;
    }
    setSubmitting(true);
    setFormError("");

    try {
      const res = editing
        ? await apiFetch(`/api/properties/${propertyId}/owners/${editing.id}`, {
            method: "PATCH",
            body: {
              relationshipType: form.relationshipType,
              sharePercent: form.sharePercent ? Number(form.sharePercent) : null,
              isPrimary: Boolean(form.isPrimary),
              notes: form.notes.trim(),
            },
          })
        : await apiFetch(`/api/properties/${propertyId}/owners`, {
            method: "POST",
            body: {
              customerId: form.customerId,
              relationshipType: form.relationshipType,
              sharePercent: form.sharePercent ? Number(form.sharePercent) : null,
              isPrimary: Boolean(form.isPrimary),
              ...(form.startedAt ? { startedAt: new Date(form.startedAt).toISOString() } : {}),
              notes: form.notes.trim(),
            },
          });

      if (!res.ok) {
        setFormError(res.message);
        toast({ title: "ذخیره ارتباط ممکن نشد", description: res.message, tone: "error" });
        return;
      }

      toast({
        title: editing ? "ارتباط مالکیت به‌روزرسانی شد" : "ارتباط مالکیت/سپرده‌گذاری ثبت شد",
        tone: "success",
      });
      setModalOpen(false);
      loadRelationships();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEndRelationship(rel) {
    if (endingId) return;
    setEndingId(rel.id);
    try {
      const res = await apiFetch(`/api/properties/${propertyId}/owners/${rel.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast({ title: "پایان دادن به ارتباط ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({
        title: "ارتباط خاتمه یافت",
        description: "سابقه تاریخی این ارتباط حفظ شد.",
        tone: "success",
      });
      loadRelationships();
    } finally {
      setEndingId(null);
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3 w-full">
          <div>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-4 text-navy-700" aria-hidden="true" />
              مالکان، نمایندگان و سپرده‌گذاری آژانس
            </CardTitle>
            <CardDescription>
              ارتباطات حقوقی و قراردادی افراد با این ملک (مستقل از مشاور مسئول فایل).
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {endedItems.length > 0 ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowEnded((prev) => !prev)}
              >
                {showEnded
                  ? "فقط فعال‌ها"
                  : `نمایش سابقه (${faNumber(endedItems.length)})`}
              </Button>
            ) : null}
            {canManageOwners ? (
              <Button size="sm" variant="secondary" icon={Plus} onClick={openCreate}>
                ثبت ارتباط
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>

      {loading ? (
        <p className="text-xs text-muted">در حال دریافت ارتباطات مالکیت...</p>
      ) : error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : visibleItems.length ? (
        <div className="space-y-3">
          {visibleItems.map((rel) => {
            const hasCustomerAccess = Boolean(rel.customer?.name);
            const isAgencyMandate = rel.relationshipType === "agency_listing";
            return (
              <div
                key={rel.id}
                className={`rounded-2xl border p-4 space-y-2 ${
                  !rel.isActive
                    ? "border-line bg-ivory-50/70 opacity-75"
                    : isAgencyMandate
                      ? "border-amber-200 bg-amber-50/35"
                      : "border-line bg-ivory-25"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PropertyRelationshipBadge type={rel.relationshipType} />
                      {rel.isPrimary ? (
                        <Badge tone="info">
                          <ShieldCheck className="size-3" aria-hidden="true" />
                          اصلی
                        </Badge>
                      ) : null}
                      {rel.sharePercent ? (
                        <Badge tone="neutral">سهم {faNumber(rel.sharePercent)}٪</Badge>
                      ) : null}
                      {!rel.isActive ? <Badge tone="neutral">خاتمه‌یافته</Badge> : null}
                    </div>

                    {hasCustomerAccess ? (
                      <div className="flex flex-wrap items-center gap-3 pt-0.5">
                        <Link
                          href={`/customers/${rel.customerId}`}
                          className="text-sm font-bold text-ink hover:text-navy-700 hover:underline"
                        >
                          {rel.customer.name}
                        </Link>
                        {rel.customer.phone ? (
                          <span
                            className="inline-flex items-center gap-1 text-xs text-muted"
                            dir="ltr"
                          >
                            <Phone className="size-3" aria-hidden="true" />
                            {formatPhone(rel.customer.phone)}
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <p className="inline-flex items-center gap-1.5 pt-0.5 text-xs font-medium text-muted">
                        <Lock className="size-3.5" aria-hidden="true" />
                        مشخصات تماس خارج از محدوده دسترسی مشتریان شما است.
                      </p>
                    )}
                  </div>

                  {canManageOwners && rel.isActive && hasCustomerAccess ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(rel)}
                        className="rounded-lg p-1.5 text-muted hover:bg-ivory-100 hover:text-ink"
                        aria-label="ویرایش ارتباط"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={endingId === rel.id}
                        onClick={() => handleEndRelationship(rel)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-danger hover:bg-danger-soft"
                        title="پایان دادن به ارتباط (با حفظ تاریخچه)"
                      >
                        <XCircle className="size-3.5" aria-hidden="true" />
                        خاتمه
                      </button>
                    </div>
                  ) : null}
                </div>

                {rel.notes ? (
                  <p className="rounded-xl bg-white/80 px-3 py-2 text-xs leading-6 text-ink-soft">
                    {rel.notes}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="size-3" aria-hidden="true" />
                    شروع: {formatJalaliDateTime(rel.startedAt)}
                  </span>
                  {rel.endedAt ? (
                    <span>پایان: {formatJalaliDateTime(rel.endedAt)}</span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-muted">
          هنوز مالک، فروشنده یا سپرده‌گذاری برای این ملک ثبت نشده است.
        </p>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!submitting) setModalOpen(false);
        }}
        title={editing ? "ویرایش ارتباط مالکیت" : "ثبت ارتباط جدید با ملک"}
        description="مالکیت قانونی، فروشندگی، نمایندگی و سپرده‌گذاری آژانس را به‌صورت جداگانه ثبت کنید."
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
            >
              {formError}
            </div>
          ) : null}

          {!editing ? (
            <Select
              label="شخص مرتبط"
              required
              value={form.customerId}
              onChange={(e) => setForm((p) => ({ ...p, customerId: e.target.value }))}
              placeholder={customers.length ? "انتخاب شخص از فهرست" : "شخصی در محدوده شما نیست"}
              options={customers.map((c) => ({
                value: c.id,
                label: `${c.name}${c.phone ? ` · ${formatPhone(c.phone)}` : ""}`,
              }))}
            />
          ) : (
            <div className="rounded-xl border border-line bg-ivory-50 px-3.5 py-2.5 text-xs font-bold text-ink">
              شخص: {editing.customer?.name || "—"}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="نوع ارتباط"
              value={form.relationshipType}
              onChange={(e) => setForm((p) => ({ ...p, relationshipType: e.target.value }))}
              options={PROPERTY_RELATIONSHIP_OPTIONS.map((o) => ({
                value: o.value,
                label: o.label,
              }))}
            />
            <NumberInput
              label="درصد سهم (۱ تا ۱۰۰)"
              optional
              value={form.sharePercent}
              onChange={(val) => setForm((p) => ({ ...p, sharePercent: val }))}
              placeholder="مثلاً 50"
            />
          </div>

          {!editing ? (
            <Input
              label="تاریخ شروع ارتباط"
              optional
              type="date"
              value={form.startedAt}
              onChange={(e) => setForm((p) => ({ ...p, startedAt: e.target.value }))}
            />
          ) : null}

          <Checkbox
            label="ارتباط اصلی این ملک"
            checked={form.isPrimary}
            onChange={(checked) => setForm((p) => ({ ...p, isPrimary: checked }))}
          />

          <Textarea
            label="یادداشت ارتباط"
            optional
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="مثلاً دارای وکالت‌نامه رسمی فروش، یا تاریخ پایان قرارداد سپرده‌گذاری..."
          />

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="secondary" disabled={submitting} onClick={() => setModalOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" disabled={submitting || (!editing && !form.customerId)}>
              {submitting ? "در حال ذخیره..." : "ذخیره ارتباط"}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
