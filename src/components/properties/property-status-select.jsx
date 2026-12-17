"use client";

import { Select } from "@/components/ui/form";
import { PROPERTY_STATUS_META, PROPERTY_STATUS_OPTIONS } from "@/data/constants";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

export function PropertyStatusSelect({ property, className, hint }) {
  const { setPropertyStatus } = useAppState();
  const { toast } = useToast();

  function handleChange(event) {
    const nextStatus = event.target.value;
    const changed = setPropertyStatus(property.id, nextStatus);
    if (changed) {
      toast({
        title: "وضعیت فایل به‌روزرسانی شد",
        description: `وضعیت جدید: ${PROPERTY_STATUS_META[nextStatus]?.label || nextStatus}`,
        tone: "success",
      });
    }
  }

  return (
    <Select
      label="وضعیت فایل"
      value={property.status}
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
