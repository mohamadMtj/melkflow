"use client";

import { useState } from "react";
import { Select } from "@/components/ui/form";
import { PROPERTY_STATUS_META, PROPERTY_STATUS_OPTIONS } from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/providers/toast-provider";

export function PropertyStatusSelect({
  property,
  disabled = false,
  onUpdated,
  className,
  hint,
}) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  async function handleChange(event) {
    const nextStatus = event.target.value;
    if (!property?.id || nextStatus === property.status || saving) return;

    setSaving(true);
    try {
      const result = await apiFetch(`/api/properties/${property.id}`, {
        method: "PATCH",
        body: { status: nextStatus },
      });

      if (!result.ok) {
        toast({
          title: "تغییر وضعیت ممکن نشد",
          description: result.message,
          tone: "error",
        });
        return;
      }

      onUpdated?.(result.data.property);
      toast({
        title: "وضعیت فایل به‌روزرسانی شد",
        description: `وضعیت جدید: ${PROPERTY_STATUS_META[nextStatus]?.label || nextStatus}`,
        tone: "success",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Select
      label="وضعیت فایل"
      value={property.status}
      disabled={disabled || saving}
      onChange={handleChange}
      options={PROPERTY_STATUS_OPTIONS.map((option) => ({
        value: option.value,
        label: option.label,
      }))}
      hint={hint ?? "با تغییر وضعیت، فهرست فایل‌ها و داشبورد به‌روز می‌شوند."}
      wrapperClassName={className}
    />
  );
}
