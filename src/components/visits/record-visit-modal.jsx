"use client";

import { useEffect, useState } from "react";
import { Lock, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  VISIT_DECISION_OPTIONS,
  VISIT_INTEREST_OPTIONS,
  VISIT_STATUS_OPTIONS,
} from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

function toLocalDateTimeInput(iso) {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function emptyItem(propertyId = "") {
  return {
    propertyId,
    interestLevel: "medium",
    decision: "considering",
    feedback: "",
    privateNotes: "",
    nextStep: "",
  };
}

export function RecordVisitModal({
  open,
  onClose,
  visit = null,
  initialCustomerId = "",
  initialPropertyId = "",
  onSaved,
}) {
  const { currentUser, hasPerm } = useAppState();
  const { toast } = useToast();

  const isEdit = Boolean(visit);
  const canEditPrivateNotes =
    !isEdit ||
    currentUser?.role === "owner" ||
    hasPerm("visits.private_notes.view") ||
    visit?.agentId === currentUser?.id;

  const [customers, setCustomers] = useState([]);
  const [properties, setProperties] = useState([]);

  const [customerId, setCustomerId] = useState("");
  const [visitedAt, setVisitedAt] = useState("");
  const [status, setStatus] = useState("scheduled");
  const [overallFeedback, setOverallFeedback] = useState("");
  const [privateNotes, setPrivateNotes] = useState("");
  const [items, setItems] = useState([]);
  const [requestKey, setRequestKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setError("");
      if (visit) {
        setCustomerId(visit.customerId || "");
        setVisitedAt(toLocalDateTimeInput(visit.visitedAt));
        setStatus(visit.status || "scheduled");
        setOverallFeedback(visit.overallFeedback || "");
        setPrivateNotes(visit.privateNotes || "");
        setItems(
          Array.isArray(visit.items) && visit.items.length
            ? visit.items.map((item) => ({
                propertyId: item.propertyId,
                interestLevel: item.interestLevel || "none",
                decision: item.decision || "considering",
                feedback: item.feedback || "",
                privateNotes: item.privateNotes || "",
                nextStep: item.nextStep || "",
              }))
            : [emptyItem()],
        );
        setRequestKey("");
      } else {
        setCustomerId(initialCustomerId || "");
        setVisitedAt(toLocalDateTimeInput(new Date().toISOString()));
        setStatus("scheduled");
        setOverallFeedback("");
        setPrivateNotes("");
        setItems([emptyItem(initialPropertyId || "")]);
        const key =
          typeof crypto !== "undefined" && crypto.randomUUID
            ? `visit-${crypto.randomUUID()}`
            : `visit-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        setRequestKey(key);
      }
    });
    return () => {
      active = false;
    };
  }, [initialCustomerId, initialPropertyId, open, visit]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.all([
      apiFetch("/api/customers?pageSize=100"),
      apiFetch("/api/properties?pageSize=100"),
    ]).then(([custRes, propRes]) => {
      if (!active) return;
      if (custRes.ok) setCustomers(custRes.data?.items || []);
      if (propRes.ok) setProperties(propRes.data?.items || []);
    });
    return () => {
      active = false;
    };
  }, [open]);

  function updateItem(index, patch) {
    setItems((prev) => prev.map((it, idx) => (idx === index ? { ...it, ...patch } : it)));
  }

  function addItemRow() {
    setItems((prev) => [...prev, emptyItem()]);
  }

  function removeItemRow(index) {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    if (!isEdit && !customerId) {
      setError("انتخاب مشتری الزامی است.");
      return;
    }
    const validItems = items.filter((it) => it.propertyId);
    if (!validItems.length) {
      setError("حداقل یک ملک برای بازدید انتخاب کنید.");
      return;
    }
    const propertyIds = validItems.map((it) => it.propertyId);
    if (new Set(propertyIds).size !== propertyIds.length) {
      setError("هر ملک فقط یک‌بار می‌تواند در یک جلسه بازدید قرار گیرد.");
      return;
    }

    setSubmitting(true);
    setError("");

    const payloadItems = validItems.map((it, idx) => ({
      propertyId: it.propertyId,
      interestLevel: it.interestLevel,
      decision: it.decision,
      feedback: (it.feedback || "").trim(),
      ...(canEditPrivateNotes ? { privateNotes: (it.privateNotes || "").trim() } : {}),
      nextStep: (it.nextStep || "").trim(),
      sortOrder: idx,
    }));

    const visitedIso = visitedAt ? new Date(visitedAt).toISOString() : undefined;

    try {
      const res = isEdit
        ? await apiFetch(`/api/visits/${visit.id}`, {
            method: "PATCH",
            body: {
              ...(visitedIso ? { visitedAt: visitedIso } : {}),
              status,
              overallFeedback: overallFeedback.trim(),
              ...(canEditPrivateNotes ? { privateNotes: privateNotes.trim() } : {}),
              items: payloadItems,
            },
          })
        : await apiFetch("/api/visits", {
            method: "POST",
            body: {
              customerId,
              ...(visitedIso ? { visitedAt: visitedIso } : {}),
              status,
              overallFeedback: overallFeedback.trim(),
              ...(canEditPrivateNotes ? { privateNotes: privateNotes.trim() } : {}),
              ...(requestKey ? { requestKey } : {}),
              items: payloadItems,
            },
          });

      if (!res.ok) {
        setError(res.message);
        toast({ title: "ذخیره بازدید ممکن نشد", description: res.message, tone: "error" });
        return;
      }

      toast({
        title: isEdit ? "بازدید به‌روزرسانی شد" : "جلسه بازدید ثبت شد",
        tone: "success",
      });
      onSaved?.(res.data?.visit);
      onClose?.();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose?.();
      }}
      title={isEdit ? "ویرایش جلسه بازدید" : "ثبت بازدید ملکی جدید"}
      description="یک جلسه بازدید می‌تواند شامل یک یا چند ملک باشد. بازدید تکراری همیشه رکورد مستقل می‌سازد."
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
          >
            {error}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          {!isEdit ? (
            <Select
              label="شخص (بازدیدکننده)"
              required
              value={customerId}
              disabled={Boolean(initialCustomerId)}
              onChange={(e) => setCustomerId(e.target.value)}
              placeholder="انتخاب مشتری"
              options={customers.map((c) => ({ value: c.id, label: c.name }))}
            />
          ) : (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-ink-soft">شخص (بازدیدکننده)</p>
              <div className="flex h-11 items-center rounded-control border border-line bg-ivory-50 px-3 text-sm font-bold text-ink">
                {visit?.customer?.name || "—"}
              </div>
            </div>
          )}

          <Input
            label="تاریخ و ساعت بازدید"
            type="datetime-local"
            required
            value={visitedAt}
            onChange={(e) => setVisitedAt(e.target.value)}
          />

          <Select
            label="وضعیت جلسه"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={VISIT_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          />
        </div>

        <Textarea
          label="بازخورد کلی جلسه (قابل مشاهده برای کاربران مجاز)"
          optional
          rows={2}
          value={overallFeedback}
          onChange={(e) => setOverallFeedback(e.target.value)}
          placeholder="جمع‌بندی عمومی مشتری از املاک بازدیدشده..."
        />

        {canEditPrivateNotes ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50/60 p-4 space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
              <Lock className="size-3.5 text-amber-700" aria-hidden="true" />
              یادداشت محرمانه داخلی و استراتژی فروش (فقط مشاور ثبت‌کننده و مدیر مجاز)
            </p>
            <Textarea
              rows={2}
              value={privateNotes}
              onChange={(e) => setPrivateNotes(e.target.value)}
              placeholder="حساسیت واقعی بودجه، استراتژی مذاکره، نکات محرمانه..."
              aria-label="یادداشت محرمانه جلسه بازدید"
            />
          </div>
        ) : null}

        <div className="space-y-3 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-ink">املاک این جلسه بازدید</h3>
              <p className="text-xs text-muted">
                میزان علاقه، تصمیم، بازخورد عادی و گام بعدی را برای هر ملک جداگانه ثبت کنید.
              </p>
            </div>
            <Button type="button" size="sm" variant="secondary" icon={Plus} onClick={addItemRow}>
              افزودن ملک
            </Button>
          </div>

          <div className="space-y-3">
            {items.map((item, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-line bg-ivory-25 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="grid flex-1 gap-3 sm:grid-cols-3">
                    <Select
                      label="فایل ملکی"
                      required
                      value={item.propertyId}
                      onChange={(e) => updateItem(idx, { propertyId: e.target.value })}
                      placeholder="انتخاب ملک"
                      options={properties.map((p) => ({
                        value: p.id,
                        label: `${p.code} · ${p.title}`,
                      }))}
                    />
                    <Select
                      label="میزان علاقه"
                      value={item.interestLevel}
                      onChange={(e) => updateItem(idx, { interestLevel: e.target.value })}
                      options={VISIT_INTEREST_OPTIONS.map((o) => ({
                        value: o.value,
                        label: o.label,
                      }))}
                    />
                    <Select
                      label="تصمیم فعلی"
                      value={item.decision}
                      onChange={(e) => updateItem(idx, { decision: e.target.value })}
                      options={VISIT_DECISION_OPTIONS.map((o) => ({
                        value: o.value,
                        label: o.label,
                      }))}
                    />
                  </div>
                  {items.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeItemRow(idx)}
                      className="mt-6 rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger"
                      aria-label="حذف ملک از بازدید"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Textarea
                    label="بازخورد مشتری درباره این ملک"
                    optional
                    rows={2}
                    value={item.feedback}
                    onChange={(e) => updateItem(idx, { feedback: e.target.value })}
                    placeholder="نقاط مثبت، نقاط منفی یا دلیل رد / پسند..."
                  />
                  <Input
                    label="گام بعدی"
                    optional
                    value={item.nextStep}
                    onChange={(e) => updateItem(idx, { nextStep: e.target.value })}
                    placeholder="مثلاً ارسال پیشنهاد قیمت یا بازدید مجدد با خانواده"
                  />
                </div>

                {canEditPrivateNotes ? (
                  <Textarea
                    label="یادداشت محرمانه داخلی این ملک"
                    optional
                    rows={2}
                    value={item.privateNotes}
                    onChange={(e) => updateItem(idx, { privateNotes: e.target.value })}
                    placeholder="فقط برای مشاور ثبت‌کننده و مدیر مجاز نمایش داده می‌شود."
                  />
                ) : null}
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            انصراف
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "در حال ذخیره..." : isEdit ? "ذخیره تغییرات" : "ثبت بازدید"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ReopenVisitModal({ open, onClose, visit, onReopened }) {
  const { toast } = useToast();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setReason("");
      setError("");
    });
    return () => {
      active = false;
    };
  }, [open]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!visit || submitting) return;
    if (reason.trim().length < 5) {
      setError("ثبت دلیل حداقل ۵ کاراکتری الزامی است.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await apiFetch(`/api/visits/${visit.id}/reopen`, {
        method: "POST",
        body: { reason: reason.trim() },
      });
      if (!res.ok) {
        setError(res.message);
        toast({ title: "بازگشایی بازدید ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({ title: "بازدید با ثبت دلیل بازگشایی شد", tone: "success" });
      onReopened?.(res.data?.visit);
      onClose?.();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose?.();
      }}
      title="بازگشایی بازدید لغوشده"
      description="برای حفظ شفافیت تاریخچه، دلیل بازگشایی باید ثبت شود."
      size="sm"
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
        <Textarea
          label="دلیل بازگشایی"
          required
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="مثلاً مشتری مجدداً درخواست هماهنگی در همان روز را داد."
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            انصراف
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "در حال انجام..." : "تأیید و بازگشایی"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
