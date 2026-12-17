"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, ChevronDown, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PropertyFilters } from "@/components/properties/property-filters";
import { PropertyCard, PropertyListRow } from "@/components/properties/property-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { faNumber } from "@/lib/format";
import {
  DEFAULT_PROPERTY_FILTERS,
  filterAndSortProperties,
} from "@/lib/property-filters";
import { useAppState } from "@/providers/app-provider";

const PAGE_SIZE = 6;

export function PropertiesView({ initialQuery = "" }) {
  const router = useRouter();
  const { properties } = useAppState();
  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery);
  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_PROPERTY_FILTERS,
    q: initialQuery,
  }));
  const [view, setView] = useState("grid");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  if (prevInitialQuery !== initialQuery) {
    setPrevInitialQuery(initialQuery);
    setFilters((previous) => ({ ...previous, q: initialQuery }));
    setVisibleCount(PAGE_SIZE);
  }

  const filteredProperties = useMemo(
    () => filterAndSortProperties(properties, filters),
    [filters, properties],
  );
  const visibleProperties = filteredProperties.slice(0, visibleCount);
  const remainingCount = filteredProperties.length - visibleProperties.length;

  function updateFilters(nextFilters) {
    setFilters(nextFilters);
    setVisibleCount(PAGE_SIZE);
  }

  function resetFilters() {
    setFilters({ ...DEFAULT_PROPERTY_FILTERS });
    setVisibleCount(PAGE_SIZE);
    if (initialQuery) router.replace("/properties", { scroll: false });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="مدیریت فایل‌ها"
        title="فایل‌های ملکی"
        description={`در این فضای کاری ${faNumber(
          properties.length,
        )} فایل ثبت شده است. با جستجو و فیلترهای سریع، ملک مناسب را در چند ثانیه پیدا کنید.`}
        actions={
          <Button href="/properties/new" icon={Plus}>
            ثبت ملک جدید
          </Button>
        }
      />

      <PropertyFilters
        filters={filters}
        onChange={updateFilters}
        onReset={resetFilters}
        view={view}
        onViewChange={setView}
        resultCount={filteredProperties.length}
        totalCount={properties.length}
      />

      {visibleProperties.length ? (
        <>
          {view === "grid" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleProperties.map((property) => (
                <PropertyCard key={property.id} property={property} />
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {visibleProperties.map((property) => (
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
                onClick={() => setVisibleCount((previous) => previous + PAGE_SIZE)}
              >
                نمایش {faNumber(Math.min(PAGE_SIZE, remainingCount))} فایل بیشتر
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <EmptyState
          icon={Building2}
          title="ملکی با این مشخصات پیدا نشد"
          description="عبارت جستجو یا فیلترها را تغییر دهید تا فایل‌های بیشتری نمایش داده شوند."
          action={
            <Button type="button" variant="secondary" onClick={resetFilters}>
              پاک کردن فیلترها
            </Button>
          }
        />
      )}
    </div>
  );
}
