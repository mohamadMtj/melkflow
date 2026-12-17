"use client";

import { FileQuestion } from "lucide-react";
import { PropertyWizard } from "@/components/properties/property-wizard";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoading } from "@/components/ui/loading-state";
import { useAppState } from "@/providers/app-provider";

export function EditPropertyView({ propertyId }) {
  const { hydrated, properties } = useAppState();

  if (!hydrated) {
    return <PageLoading label="در حال بارگذاری فایل..." />;
  }

  const property = properties.find((item) => item.id === propertyId);
  if (!property) {
    return (
      <EmptyState
        icon={FileQuestion}
        title="فایل ملکی پیدا نشد"
        description="ممکن است این فایل حذف شده باشد یا نشانی آن درست نباشد."
        action={
          <Button href="/properties" variant="secondary">
            بازگشت به فهرست فایل‌ها
          </Button>
        }
      />
    );
  }

  return <PropertyWizard mode="edit" property={property} />;
}
