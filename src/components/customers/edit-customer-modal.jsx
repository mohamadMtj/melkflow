"use client";

import { useEffect, useState } from "react";
import { Check, Phone, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  CUSTOMER_PRIORITY_OPTIONS,
  CUSTOMER_SOURCES,
  CUSTOMER_STATUS_OPTIONS,
  PERSON_ROLE_OPTIONS,
} from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { formatPhone } from "@/lib/format";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";
import { DuplicatePhoneWarning } from "./duplicate-phone-warning";

export function EditCustomerModal({ open, onClose, customer, onUpdated }) {
  const { getScope } = useAppState();
  const { toast } = useToast();
  const canReassign = getScope("customers")?.manageScope === "workspace";

  const [assignees, setAssignees] = useState([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("active");
  const [priority, setPriority] = useState("medium");
  const [source, setSource] = useState("ثبت دستی");
  const [notes, setNotes] = useState("");
  const [agentId, setAgentId] = useState("");
  const [selectedRoles, setSelectedRoles] = useState([]);
  const [confirmedRoles, setConfirmedRoles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [extraPhones, setExtraPhones] = useState([]);
  const [newPhone, setNewPhone] = useState("");
  const [newPhoneLabel, setNewPhoneLabel] = useState("");
  const [newPhoneNotes, setNewPhoneNotes] = useState("");
  const [phoneBusy, setPhoneBusy] = useState(false);

  useEffect(() => {
    if (!open || !customer) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setName(customer.name || "");
      setPhone(customer.phone || "");
      setEmail(customer.email || "");
      setStatus(customer.status || "active");
      setPriority(customer.priority || "medium");
      setSource(customer.source || "ثبت دستی");
      setNotes(customer.notes || "");
      setAgentId(customer.agentId || "");
      setSelectedRoles((customer.roles || []).map((r) => (typeof r === "string" ? r : r.role)));
      setConfirmedRoles([]);
      setExtraPhones(customer.extraPhones || []);
      setNewPhone("");
      setNewPhoneLabel("");
      setNewPhoneNotes("");
      setFormError("");
    });
    return () => {
      active = false;
    };
  }, [customer, open]);

  useEffect(() => {
    if (!open || !canReassign) return;
    let active = true;
    apiFetch("/api/team/assignees").then((res) => {
      if (active && res.ok) setAssignees(res.data?.assignees || []);
    });
    return () => {
      active = false;
    };
  }, [canReassign, open]);

  const inferredRolesSet = new Set(
    (customer?.roles || [])
      .filter((r) => typeof r === "object" && r.source === "inferred")
      .map((r) => r.role),
  );

  function toggleRole(role) {
    setSelectedRoles((prev) => {
      if (prev.includes(role)) {
        setConfirmedRoles((c) => c.filter((item) => item !== role));
        return prev.filter((item) => item !== role);
      }
      return [...prev, role];
    });
  }

  function toggleConfirmRole(role) {
    setConfirmedRoles((prev) =>
      prev.includes(role) ? prev.filter((item) => item !== role) : [...prev, role],
    );
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!customer || submitting || !name.trim() || !phone.trim()) return;
    setSubmitting(true);
    setFormError("");

    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        status,
        priority,
        source,
        notes: notes.trim(),
        roles: selectedRoles,
        confirmedRoles: confirmedRoles.filter((r) => selectedRoles.includes(r)),
      };
      if (canReassign && agentId) {
        payload.agentId = agentId;
      }

      const res = await apiFetch(`/api/customers/${customer.id}`, {
        method: "PATCH",
        body: payload,
      });
      if (!res.ok) {
        setFormError(res.message);
        toast({ title: "ویرایش پرونده ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({ title: "تغییرات پرونده ذخیره شد", tone: "success" });
      onUpdated?.(res.data.customer);
      onClose?.();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddExtraPhone() {
    if (!customer || phoneBusy || !newPhone.trim()) return;
    setPhoneBusy(true);
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/phones`, {
        method: "POST",
        body: {
          phone: newPhone.trim(),
          label: newPhoneLabel.trim(),
          notes: newPhoneNotes.trim(),
        },
      });
      if (!res.ok) {
        toast({ title: "افزودن شماره ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      const nextExtra = [...extraPhones, res.data.phone];
      setExtraPhones(nextExtra);
      setNewPhone("");
      setNewPhoneLabel("");
      setNewPhoneNotes("");
      const hasDup = (res.data.duplicateWarning || []).length > 0;
      toast({
        title: "شماره تماس اضافه شد",
        description: hasDup
          ? "توجه: شماره مشابهی در پرونده دیگری وجود دارد."
          : "شماره در پرونده ذخیره شد.",
        tone: hasDup ? "info" : "success",
      });
      onUpdated?.({ ...customer, extraPhones: nextExtra });
    } finally {
      setPhoneBusy(false);
    }
  }

  async function handleDeleteExtraPhone(phoneId) {
    if (!customer || phoneBusy) return;
    setPhoneBusy(true);
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/phones/${phoneId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast({ title: "حذف شماره ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      const nextExtra = extraPhones.filter((p) => p.id !== phoneId);
      setExtraPhones(nextExtra);
      toast({ title: "شماره تماس حذف شد", tone: "success" });
      onUpdated?.({ ...customer, extraPhones: nextExtra });
    } finally {
      setPhoneBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose?.();
      }}
      title="ویرایش پرونده شخص"
      description="اطلاعات تماس، نقش‌ها و شماره‌های اضافی شخص را مدیریت کنید."
      size="lg"
    >
      <form onSubmit={handleSave} className="space-y-5">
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
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            label="شماره تماس اصلی"
            required
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        <DuplicatePhoneWarning
          phone={phone}
          excludeCustomerId={customer?.id}
          enabled={open && phone.trim() !== (customer?.phone || "").trim()}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="ایمیل"
            optional
            type="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Select
            label="منبع آشنایی"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            options={CUSTOMER_SOURCES.map((s) => ({ value: s, label: s }))}
          />
          <Select
            label="وضعیت پرونده"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={CUSTOMER_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          />
          <Select
            label="اولویت"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            options={CUSTOMER_PRIORITY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          />
          {canReassign && assignees.length > 0 ? (
            <Select
              label="مشاور مسئول"
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              options={assignees.map((m) => ({ value: m.id, label: m.name }))}
            />
          ) : null}
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <div>
            <p className="text-sm font-bold text-ink">نقش‌های این شخص</p>
            <p className="text-xs text-muted">
              یک شخص می‌تواند همزمان خریدار، فروشنده یا مستأجر باشد. نقش‌های استنباط‌شده فقط با
              تأیید دستی شما به تأییدشده تبدیل می‌شوند.
            </p>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {PERSON_ROLE_OPTIONS.map((roleOpt) => {
              const checked = selectedRoles.includes(roleOpt.value);
              const isInferred = checked && inferredRolesSet.has(roleOpt.value);
              const confirmed = confirmedRoles.includes(roleOpt.value);
              return (
                <div
                  key={roleOpt.value}
                  className="rounded-xl border border-line bg-ivory-25 p-3 space-y-2"
                >
                  <Checkbox
                    label={roleOpt.label}
                    checked={checked}
                    onChange={() => toggleRole(roleOpt.value)}
                  />
                  {isInferred ? (
                    <div className="border-t border-line pt-2">
                      <Badge tone="warning" className="mb-1.5">
                        استنباط‌شده
                      </Badge>
                      <Checkbox
                        label={
                          <span className="inline-flex items-center gap-1 text-[11px]">
                            <Check className="size-3 text-success" aria-hidden="true" />
                            تأیید دستی این نقش
                          </span>
                        }
                        checked={confirmed}
                        onChange={() => toggleConfirmRole(roleOpt.value)}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <div>
            <p className="text-sm font-bold text-ink">شماره‌های تماس اضافی</p>
            <p className="text-xs text-muted">
              امکان ثبت شماره همراه دوم، دفتر کار یا شماره خانوادگی با برچسب دلخواه.
            </p>
          </div>

          {extraPhones.length > 0 ? (
            <ul className="space-y-2">
              {extraPhones.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ivory-25 px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <Phone className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
                    <span className="font-bold text-ink" dir="ltr">
                      {formatPhone(item.phone)}
                    </span>
                    {item.label ? <Badge tone="neutral">{item.label}</Badge> : null}
                    {item.notes ? <span className="text-muted">({item.notes})</span> : null}
                  </div>
                  <button
                    type="button"
                    disabled={phoneBusy}
                    onClick={() => handleDeleteExtraPhone(item.id)}
                    className="rounded-lg p-1 text-muted hover:bg-danger-soft hover:text-danger"
                    aria-label="حذف شماره"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted">شماره اضافی ثبت نشده است.</p>
          )}

          <div className="grid gap-2 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <Input
                dir="ltr"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="0912..."
                aria-label="شماره جدید"
              />
            </div>
            <div className="sm:col-span-3">
              <Input
                value={newPhoneLabel}
                onChange={(e) => setNewPhoneLabel(e.target.value)}
                placeholder="برچسب (مثلاً همسر)"
                aria-label="برچسب شماره"
              />
            </div>
            <div className="sm:col-span-3">
              <Input
                value={newPhoneNotes}
                onChange={(e) => setNewPhoneNotes(e.target.value)}
                placeholder="یادداشت کوتاه"
                aria-label="یادداشت شماره"
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={Plus}
                className="w-full h-11"
                disabled={phoneBusy || newPhone.trim().length < 7}
                onClick={handleAddExtraPhone}
              >
                افزودن
              </Button>
            </div>
          </div>
          <DuplicatePhoneWarning
            phone={newPhone}
            excludeCustomerId={customer?.id}
            enabled={open && newPhone.trim().length >= 7}
          />
        </div>

        <Textarea
          label="یادداشت عمومی پرونده"
          optional
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="نکات مهم درباره ترجیحات یا شرایط ارتباطی این شخص..."
        />

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            انصراف
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "در حال ذخیره..." : "ذخیره تغییرات"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
