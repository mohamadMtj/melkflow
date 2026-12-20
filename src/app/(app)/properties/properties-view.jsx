"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Building2, ChevronDown, Plus, RefreshCw, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PropertyFilters } from "@/components/properties/property-filters";
import { PropertyCard, PropertyListRow } from "@/components/properties/property-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoading } from "@/components/ui/loading-state";
import { apiFetch } from "@/lib/api-client";
import { faNumber } from "@/lib/format";
import { DEFAULT_PROPERTY_FILTERS } from "@/lib/property-filters";
import { useAppState } from "@/providers/app-provider";

const PAGE_SIZE = 12;

function buildQueryParams(filters, page) {
  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("pageSize", String(PAGE_SIZE));
  if (filters.q) params.set("q", filters.q);
  if (filters.dealType) params.set("dealType", filters.dealType);
  if (filters.propertyType) params.set("propertyType", filters.propertyType);
  if (filters.status) params.set("status", filters.status);
  if (filters.district) params.set("district", filters.district);
  if (filters.sort) params.set("sort", filters.sort);
  if (filters.minArea) params.set("minArea", String(filters.minArea));
  if (filters.maxArea) params.set("maxArea", String(filters.maxArea));
  if (filters.maxBudget) params.set("maxBudget", String(filters.maxBudget));
  if (Number(filters.minBedrooms) > 0) params.set("minBedrooms", String(filters.minBedrooms));
  return params.toString();
}

export function PropertiesView({ initialQuery = "" }) {
  const router = useRouter();
  const { hasPerm } = useAppState();
  const canCreate = hasPerm("properties.create");

  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery);
  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_PROPERTY_FILTERS,
    q: initialQuery,
  }));
  const [view, setView] = useState("grid");
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: PAGE_SIZE, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorState, setErrorState] = useState(null);

  if (prevInitialQuery !== initialQuery) {
    setPrevInitialQuery(initialQuery);
    setFilters((previous) => ({ ...previous, q: initialQuery }));
  }

  const fetchProperties = useCallback(async (activeFilters, page = 1, append = false) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setErrorState(null);

    const qs = buildQueryParams(activeFilters, page);
    const result = await apiFetch(`/api/properties?${qs}`);

    if (!result.ok) {
      setErrorState({ status: result.status, message: result.message });
      if (!append) setItems([]);
    } else {
      const nextItems = result.data?.items || [];
      setItems((prev) => (append ? [...prev, ...nextItems] : nextItems));
      setPagination(
        result.data?.pagination || {
          page,
          pageSize: PAGE_SIZE,
          total: nextItems.length,
          totalPages: 1,
        },
      );
    }

    setLoading(false);
    setLoadingMore(false);
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      fetchProperties(filters, 1, false);
    });
  }, [fetchProperties, filters]);

  function updateFilters(nextFilters) {
    setFilters(nextFilters);
  }

  function resetFilters() {
    setFilters({ ...DEFAULT_PROPERTY_FILTERS });
    if (initialQuery) router.replace("/properties", { scroll: false });
  }

  if (errorState?.status === 403) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="دسترسی به فایل‌های ملکی مجاز نیست"
        description={errorState.message}
        action={
          <Button href="/dashboard" variant="secondary">
            بازگشت به داشبورد
          </Button>
        }
      />
    );
  }

  const remainingCount = Math.max(0, pagination.total - items.length);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="مدیریت فایل‌ها"
        title="فایل‌های ملکی"
        description={`در این فضای کاری ${faNumber(
          pagination.total,
        )} فایل مطابق با فیلتر فعلی یافت شد.`}
        actions={
          canCreate ? (
            <Button href="/properties/new" icon={Plus}>
              ثبت ملک جدید
            </Button>
          ) : null
        }
      />

      <PropertyFilters
        filters={filters}
        onChange={updateFilters}
        onReset={resetFilters}
        view={view}
        onViewChange={setView}
        resultCount={pagination.total}
        totalCount={pagination.total}
      />

      {loading ? (
        <PageLoading label="در حال دریافت فایل‌های ملکی..." />
      ) : errorState ? (
        <EmptyState
          icon={AlertCircle}
          title="دریافت فایل‌ها ممکن نشد"
          description={errorState.message}
          action={
            <Button
              type="button"
              variant="secondary"
              icon={RefreshCw}
              onClick={() => fetchProperties(filters, 1, false)}
            >
              تلاش مجدد
            </Button>
          }
        />
      ) : items.length ? (
        <>
          {view === "grid" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((property) => (
                <PropertyCard key={property.id} property={property} />
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((property) => (
                <PropertyListRow key={property.id} property={property} />
              ))}
            </div>
          )}

          {remainingCount > 0 ? (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="secondary"
                icon={ChevronDown}
                disabled={loadingMore}
                onClick={() => fetchProperties(filters, pagination.page + 1, true)}
              >
                {loadingMore
                  ? "در حال بارگذاری..."
                  : `نمایش ${faNumber(Math.min(PAGE_SIZE, remainingCount))} فایل بیشتر`}
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <EmptyState
          icon={Building2}
          title="ملکی با این مشخصات پیدا نشد"
          description={
            filters.q || filters.dealType || filters.propertyType || filters.status || filters.district
              ? "عبارت جستجو یا فیلترها را تغییر دهید تا فایل‌های بیشتری نمایش داده شوند."
              : "هنوز فایل ملکی در این فضای کاری ثبت نشده است."
          }
          action={
            filters.q || filters.dealType || filters.propertyType || filters.status || filters.district ? (
              <Button type="button" variant="secondary" onClick={resetFilters}>
                پاک کردن فیلترها
              </Button>
            ) : canCreate ? (
              <Button href="/properties/new" icon={Plus}>
                ثبت اولین ملک
              </Button>
            ) : null
          }
        />
      )}
    </div>
  );
}
