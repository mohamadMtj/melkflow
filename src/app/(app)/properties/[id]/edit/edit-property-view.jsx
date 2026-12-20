"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, FileQuestion, RefreshCw, ShieldAlert } from "lucide-react";
import { PropertyWizard } from "@/components/properties/property-wizard";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoading } from "@/components/ui/loading-state";
import { apiFetch } from "@/lib/api-client";

export function EditPropertyView({ propertyId }) {
  const [property, setProperty] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(null);

  const loadProperty = useCallback(async () => {
    setLoading(true);
    setErrorState(null);
    const result = await apiFetch(`/api/properties/${propertyId}`);
    if (!result.ok) {
      setErrorState({ status: result.status, message: result.message });
      setProperty(null);
    } else {
      setProperty(result.data.property);
    }
    setLoading(false);
  }, [propertyId]);

  useEffect(() => {
    queueMicrotask(() => {
      loadProperty();
    });
  }, [loadProperty]);

  if (loading) {
    return <PageLoading label="در حال بارگذاری فایل..." />;
  }

  if (errorState?.status === 403) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="مجوز ویرایش این فایل را ندارید"
        description={errorState.message}
        action={
          <Button href="/properties" variant="secondary">
            بازگشت به فهرست فایل‌ها
          </Button>
        }
      />
    );
  }

  if (errorState && errorState.status !== 404) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="دریافت اطلاعات فایل ممکن نشد"
        description={errorState.message}
        action={
          <Button variant="secondary" icon={RefreshCw} onClick={loadProperty}>
            تلاش مجدد
          </Button>
        }
      />
    );
  }

  if (!property) {
    return (
      <EmptyState
        icon={FileQuestion}
        title="فایل ملکی پیدا نشد"
        description="ممکن است این فایل بایگانی شده باشد یا نشانی آن درست نباشد."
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
