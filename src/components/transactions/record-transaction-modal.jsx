"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Lock, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, NumberInput, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  DEAL_TYPE_OPTIONS,
  TRANSACTION_PARTY_ROLE_OPTIONS,
  TRANSACTION_STATUS_OPTIONS,
} from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

function emptyParty(customerId = "", role = "buyer", isPrimary = false) {
  return { customerId, role, isPrimary, sharePercent: "", notes: "" };
}

function toDateInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function RecordTransactionModal({
  open,
  onClose,
  transaction = null,
  initialPropertyId = "",
  initialCustomerId = "",
  onSaved,
}) {
  const { currentUser, hasPerm } = useAppState();
  const { toast } = useToast();

  const isEdit = Boolean(transaction);
  const isCompletedLocked = isEdit && transaction?.status === "completed";
  const canEditPrivateFinancials =
    !isEdit ||
    currentUser?.role === "owner" ||
    hasPerm("transactions.private.view") ||
    transaction?.agentId === currentUser?.id;

  const [customers, setCustomers] = useState([]);
  const [properties, setProperties] = useState([]);

  const [propertyId, setPropertyId] = useState("");
  const [dealType, setDealType] = useState("sale");
  const [status, setStatus] = useState("pending");
  const [transactionDate, setTransactionDate] = useState("");
  const [finalPrice, setFinalPrice] = useState("");
  const [finalDeposit, setFinalDeposit] = useState("");
  const [finalMonthlyRent, setFinalMonthlyRent] = useState("");
  const [commissionAmount, setCommissionAmount] = useState("");
  const [contractRef, setContractRef] = useState("");
  const [notes, setNotes] = useState("");
  const [parties, setParties] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setError("");
      if (transaction) {
        setPropertyId(transaction.propertyId || "");
        setDealType(transaction.dealType || "sale");
        setStatus(transaction.status || "pending");
        setTransactionDate(toDateInput(transaction.transactionDate));
        setFinalPrice(transaction.finalPrice ?? "");
        setFinalDeposit(transaction.finalDeposit ?? "");
        setFinalMonthlyRent(transaction.finalMonthlyRent ?? "");
        setCommissionAmount(transaction.commissionAmount ?? "");
        setContractRef(transaction.contractRef || "");
        setNotes(transaction.notes || "");
        setParties(
          Array.isArray(transaction.parties) && transaction.parties.length
            ? transaction.parties.map((p) => ({
                customerId: p.customerId,
                role: p.role,
                isPrimary: Boolean(p.isPrimary),
                sharePercent: p.sharePercent ?? "",
                notes: p.notes || "",
              }))
            : [],
        );
      } else {
        setPropertyId(initialPropertyId || "");
        setDealType("sale");
        setStatus("pending");
        setTransactionDate(new Date().toISOString().slice(0, 10));
        setFinalPrice("");
        setFinalDeposit("");
        setFinalMonthlyRent("");
        setCommissionAmount("");
        setContractRef("");
        setNotes("");
        setParties([emptyParty(initialCustomerId || "", "buyer", true)]);
      }
    });
    return () => {
      active = false;
    };
  }, [initialCustomerId, initialPropertyId, open, transaction]);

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

  function updateParty(index, patch) {
    setParties((prev) => prev.map((p, idx) => (idx === index ? { ...p, ...patch } : p)));
  }

  function addParty() {
    setParties((prev) => [...prev, emptyParty("", dealType === "rent" ? "landlord" : "seller", false)]);
  }

  function removeParty(index) {
    setParties((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || isCompletedLocked) return;
    if (!isEdit && !propertyId) {
      setError("انتخاب ملک الزامی است.");
      return;
    }

    const validParties = parties.filter((p) => p.customerId);
    if (!isEdit && !validParties.length) {
      setError("حداقل یک طرف معامله را انتخاب کنید.");
      return;
    }

    setSubmitting(true);
    setError("");

    const dateIso = transactionDate ? new Date(`${transactionDate}T12:00:00.000Z`).toISOString() : undefined;

    try {
      const res = isEdit
        ? await apiFetch(`/api/transactions/${transaction.id}`, {
            method: "PATCH",
            body: {
              dealType,
              status,
              ...(dateIso ? { transactionDate: dateIso } : {}),
              finalPrice: dealType === "sale" && finalPrice !== "" ? Number(finalPrice) : null,
              finalDeposit: dealType === "rent" && finalDeposit !== "" ? Number(finalDeposit) : null,
              finalMonthlyRent:
                dealType === "rent" && finalMonthlyRent !== "" ? Number(finalMonthlyRent) : null,
              ...(canEditPrivateFinancials
                ? {
                    commissionAmount: commissionAmount !== "" ? Number(commissionAmount) : null,
                    notes: notes.trim(),
                  }
                : {}),
              contractRef: contractRef.trim() || null,
            },
          })
        : await apiFetch("/api/transactions", {
            method: "POST",
            body: {
              propertyId,
              dealType,
              status,
              ...(dateIso ? { transactionDate: dateIso } : {}),
              finalPrice: dealType === "sale" && finalPrice !== "" ? Number(finalPrice) : null,
              finalDeposit: dealType === "rent" && finalDeposit !== "" ? Number(finalDeposit) : null,
              finalMonthlyRent:
                dealType === "rent" && finalMonthlyRent !== "" ? Number(finalMonthlyRent) : null,
              ...(canEditPrivateFinancials
                ? {
                    commissionAmount: commissionAmount !== "" ? Number(commissionAmount) : null,
                    notes: notes.trim(),
                  }
                : {}),
              contractRef: contractRef.trim() || null,
              parties: validParties.map((p) => ({
                customerId: p.customerId,
                role: p.role,
                isPrimary: Boolean(p.isPrimary),
                sharePercent: p.sharePercent ? Number(p.sharePercent) : null,
                notes: canEditPrivateFinancials ? (p.notes || "").trim() : "",
              })),
            },
          });

      if (!res.ok) {
        setError(res.message);
        toast({ title: "ثبت معامله ممکن نشد", description: res.message, tone: "error" });
        return;
      }

      toast({
        title: isEdit ? "معامله به‌روزرسانی شد" : "معامله ثبت شد",
        description:
          status === "completed"
            ? "وضعیت ملک به‌صورت اتمیک به‌روزرسانی شد."
            : undefined,
        tone: "success",
      });
      onSaved?.(res.data?.transaction);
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
      title={isEdit ? "ویرایش معامله" : "ثبت معامله جدید"}
      description="معامله نهایی‌شده فقط از طریق عملیات رسمی «برگشت معامله» توسط کاربر مجاز قابل بازگردانی است."
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {isCompletedLocked ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              این معامله نهایی شده و قفل است. ویرایش عادی یا لغو مستقیم مجاز نیست.
            </span>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
          >
            {error}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {!isEdit ? (
            <div className="sm:col-span-2">
              <Select
                label="فایل ملکی"
                required
                value={propertyId}
                disabled={Boolean(initialPropertyId)}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setPropertyId(nextId);
                  const found = properties.find((p) => p.id === nextId);
                  if (found?.dealType) setDealType(found.dealType);
                }}
                placeholder="انتخاب ملک"
                options={properties.map((p) => ({
                  value: p.id,
                  label: `${p.code} · ${p.title}`,
                }))}
              />
            </div>
          ) : (
            <div className="sm:col-span-2 space-y-1.5">
              <p className="text-xs font-semibold text-ink-soft">فایل ملکی</p>
              <div className="flex h-11 items-center rounded-control border border-line bg-ivory-50 px-3 text-sm font-bold text-ink">
                {transaction?.property?.title || "—"}
              </div>
            </div>
          )}

          <Select
            label="نوع معامله"
            disabled={isCompletedLocked}
            value={dealType}
            onChange={(e) => setDealType(e.target.value)}
            options={DEAL_TYPE_OPTIONS}
          />

          <Select
            label="وضعیت"
            disabled={isCompletedLocked}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={TRANSACTION_STATUS_OPTIONS.filter((o) => o.value !== "cancelled").map((o) => ({
              value: o.value,
              label: o.label,
            }))}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="تاریخ معامله"
            type="date"
            disabled={isCompletedLocked}
            value={transactionDate}
            onChange={(e) => setTransactionDate(e.target.value)}
          />
          <Input
            label="شماره / کد قرارداد"
            optional
            disabled={isCompletedLocked}
            value={contractRef}
            onChange={(e) => setContractRef(e.target.value)}
            placeholder="مثلاً C-1405-102"
          />
          {dealType === "sale" ? (
            <NumberInput
              label="مبلغ نهایی معامله (تومان)"
              disabled={isCompletedLocked}
              value={finalPrice}
              onChange={setFinalPrice}
            />
          ) : (
            <>
              <NumberInput
                label="ودیعه نهایی (تومان)"
                disabled={isCompletedLocked}
                value={finalDeposit}
                onChange={setFinalDeposit}
              />
              <NumberInput
                label="اجاره ماهانه نهایی (تومان)"
                disabled={isCompletedLocked}
                value={finalMonthlyRent}
                onChange={setFinalMonthlyRent}
              />
            </>
          )}
        </div>

        {canEditPrivateFinancials ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50/60 p-4 space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
              <Lock className="size-3.5 text-amber-700" aria-hidden="true" />
              اطلاعات محرمانه مالی (فقط مشاور معامله و مدیر مجاز)
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <NumberInput
                label="مبلغ کمیسیون آژانس (تومان)"
                optional
                disabled={isCompletedLocked}
                value={commissionAmount}
                onChange={setCommissionAmount}
              />
              <Textarea
                label="یادداشت محرمانه معامله"
                optional
                rows={2}
                disabled={isCompletedLocked}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        ) : null}

        {!isEdit ? (
          <div className="space-y-3 border-t border-line pt-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-ink">طرف‌های معامله</h3>
                <p className="text-xs text-muted">
                  پشتیبانی از چند خریدار، فروشنده، موجر، مستأجر یا نماینده قانونی.
                </p>
              </div>
              <Button type="button" size="sm" variant="secondary" icon={Plus} onClick={addParty}>
                افزودن طرف
              </Button>
            </div>

            <div className="space-y-2.5">
              {parties.map((party, idx) => (
                <div
                  key={idx}
                  className="grid gap-3 rounded-2xl border border-line bg-ivory-25 p-3.5 sm:grid-cols-12 sm:items-end"
                >
                  <div className="sm:col-span-4">
                    <Select
                      label="شخص"
                      required
                      value={party.customerId}
                      onChange={(e) => updateParty(idx, { customerId: e.target.value })}
                      placeholder="انتخاب شخص"
                      options={customers.map((c) => ({ value: c.id, label: c.name }))}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Select
                      label="نقش در معامله"
                      value={party.role}
                      onChange={(e) => updateParty(idx, { role: e.target.value })}
                      options={TRANSACTION_PARTY_ROLE_OPTIONS.map((o) => ({
                        value: o.value,
                        label: o.label,
                      }))}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <NumberInput
                      label="سهم (٪)"
                      optional
                      value={party.sharePercent}
                      onChange={(val) => updateParty(idx, { sharePercent: val })}
                      placeholder="50"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pb-2 sm:col-span-3">
                    <Checkbox
                      label="اصلی"
                      checked={party.isPrimary}
                      onChange={(checked) => updateParty(idx, { isPrimary: checked })}
                    />
                    {parties.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => removeParty(idx)}
                        className="rounded-lg p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
                        aria-label="حذف طرف معامله"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            بستن
          </Button>
          {!isCompletedLocked ? (
            <Button type="submit" disabled={submitting}>
              {submitting ? "در حال ذخیره..." : isEdit ? "ذخیره تغییرات" : "ثبت معامله"}
            </Button>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}

export function ReverseTransactionModal({ open, onClose, transaction, onReversed }) {
  const { toast } = useToast();
  const [reason, setReason] = useState("");
  const [revertPropertyStatus, setRevertPropertyStatus] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setReason("");
      setRevertPropertyStatus(true);
      setError("");
    });
    return () => {
      active = false;
    };
  }, [open]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!transaction || submitting) return;
    if (reason.trim().length < 5) {
      setError("ثبت دلیل حداقل ۵ کاراکتری الزامی است.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await apiFetch(`/api/transactions/${transaction.id}/reverse`, {
        method: "POST",
        body: {
          reason: reason.trim(),
          revertPropertyStatus,
        },
      });
      if (!res.ok) {
        setError(res.message);
        toast({ title: "برگشت معامله ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({
        title: "معامله برگشت خورد",
        description: revertPropertyStatus
          ? "تاریخچه حفظ شد و وضعیت ملک به فعال بازگشت."
          : "تاریخچه معامله با ثبت دلیل برگشت به‌روزرسانی شد.",
        tone: "success",
      });
      onReversed?.(res.data?.transaction);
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
      title="برگشت معامله نهایی‌شده"
      description="این عملیات قابل ردیابی است و تاریخچه معامله را حذف نمی‌کند."
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl border border-danger-line bg-danger-soft p-3 text-xs text-danger">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>معامله در سابقه به‌عنوان «برگشت‌خورده» ثبت خواهد شد.</span>
        </div>
        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
          >
            {error}
          </div>
        ) : null}
        <Textarea
          label="دلیل برگشت معامله"
          required
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="مثلاً فسخ توافقی قرارداد با صورت‌جلسه رسمی..."
        />
        <Checkbox
          label="بازگرداندن وضعیت ملک به «فعال»"
          checked={revertPropertyStatus}
          onChange={setRevertPropertyStatus}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            انصراف
          </Button>
          <Button type="submit" variant="danger" disabled={submitting}>
            {submitting ? "در حال ثبت..." : "تأیید برگشت معامله"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
