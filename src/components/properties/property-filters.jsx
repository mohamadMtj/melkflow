"use client";

import { useId, useState } from "react";
import {
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  NumberInput,
  Select,
} from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  DEAL_TYPE_OPTIONS,
  DISTRICTS,
  PROPERTY_STATUS_OPTIONS,
  PROPERTY_TYPE_OPTIONS,
} from "@/data/constants";
import { cn } from "@/lib/cn";
import {
  EMPTY_FILTER_VALUE_BY_KEY,
  countAdvancedPropertyFilters,
  getActivePropertyFilterChips,
} from "@/lib/property-filters";
import { faNumber } from "@/lib/format";

const SORT_OPTIONS = [
  { value: "newest", label: "جدیدترین" },
  { value: "price-asc", label: "ارزان‌ترین" },
  { value: "price-desc", label: "گران‌ترین" },
  { value: "area-desc", label: "بیشترین متراژ" },
];

const QUICK_OPTIONS = {
  dealType: [{ value: "", label: "همه معاملات" }, ...DEAL_TYPE_OPTIONS],
  propertyType: [{ value: "", label: "همه انواع ملک" }, ...PROPERTY_TYPE_OPTIONS],
  status: [{ value: "", label: "همه وضعیت‌ها" }, ...PROPERTY_STATUS_OPTIONS.map((option) => ({
    value: option.value,
    label: option.label,
  }))],
  district: [
    { value: "", label: "همه محله‌ها" },
    ...DISTRICTS.map((district) => ({ value: district, label: district })),
  ],
};

const BEDROOM_OPTIONS = [
  { value: "0", label: "بدون محدودیت" },
  ...[1, 2, 3, 4, 5].map((count) => ({
    value: String(count),
    label: `حداقل ${faNumber(count)} اتاق`,
  })),
];

export function PropertyFilters({
  filters,
  onChange,
  onReset,
  view,
  onViewChange,
  resultCount,
  totalCount,
}) {
  const searchId = useId();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [advanced, setAdvanced] = useState({
    minArea: "",
    maxArea: "",
    maxBudget: "",
    minBedrooms: 0,
  });
  const [errors, setErrors] = useState({});

  const chips = getActivePropertyFilterChips(filters);
  const advancedCount = countAdvancedPropertyFilters(filters);
  const hasAnyFilter =
    Boolean(filters.q) ||
    Boolean(filters.dealType) ||
    Boolean(filters.propertyType) ||
    Boolean(filters.status) ||
    Boolean(filters.district) ||
    chips.length > 0;

  function openAdvanced() {
    setAdvanced({
      minArea: filters.minArea,
      maxArea: filters.maxArea,
      maxBudget: filters.maxBudget,
      minBedrooms: filters.minBedrooms,
    });
    setErrors({});
    setAdvancedOpen(true);
  }

  function applyAdvanced() {
    const nextErrors = {};
    const minArea = Number(advanced.minArea) || 0;
    const maxArea = Number(advanced.maxArea) || 0;
    if (minArea && maxArea && minArea > maxArea) {
      nextErrors.maxArea = "حداکثر متراژ باید بیشتر از حداقل متراژ باشد.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    onChange({
      ...filters,
      minArea: advanced.minArea,
      maxArea: advanced.maxArea,
      maxBudget: advanced.maxBudget,
      minBedrooms: advanced.minBedrooms,
    });
    setAdvancedOpen(false);
  }

  function clearAdvanced() {
    setAdvanced({ minArea: "", maxArea: "", maxBudget: "", minBedrooms: 0 });
    setErrors({});
  }

  function removeChip(key) {
    onChange({ ...filters, [key]: EMPTY_FILTER_VALUE_BY_KEY[key] });
  }

  return (
    <>
      <Card className="p-3 sm:p-4">
        <div className="space-y-3">
          <div className="flex flex-col gap-2.5 xl:flex-row">
            <div className="relative min-w-0 flex-1">
              <label htmlFor={searchId} className="sr-only">
                جستجو در فایل‌های ملکی
              </label>
              <Search
                className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                id={searchId}
                type="search"
                value={filters.q}
                onChange={(event) => onChange({ ...filters, q: event.target.value })}
                placeholder="جستجو با عنوان، محله، کد فایل یا امکانات..."
                className="h-11 w-full rounded-control border border-line-strong bg-white pe-10 ps-10 text-sm text-ink shadow-soft placeholder:text-muted/70 focus:border-navy-700 focus:outline-none focus:ring-4 focus:ring-navy-800/10 [&::-webkit-search-cancel-button]:hidden"
              />
              {filters.q ? (
                <button
                  type="button"
                  onClick={() => onChange({ ...filters, q: "" })}
                  aria-label="پاک کردن جستجو"
                  className="absolute end-3 top-1/2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-ivory-100 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:w-[650px]">
              {["dealType", "propertyType", "status", "district"].map((key) => (
                <Select
                  key={key}
                  aria-label={
                    {
                      dealType: "فیلتر نوع معامله",
                      propertyType: "فیلتر نوع ملک",
                      status: "فیلتر وضعیت فایل",
                      district: "فیلتر محله",
                    }[key]
                  }
                  value={filters[key]}
                  onChange={(event) => onChange({ ...filters, [key]: event.target.value })}
                  options={QUICK_OPTIONS[key]}
                  wrapperClassName="min-w-0"
                />
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={advancedCount ? "subtle" : "secondary"}
              size="sm"
              icon={SlidersHorizontal}
              onClick={openAdvanced}
            >
              فیلترهای بیشتر
              {advancedCount ? (
                <span className="inline-flex size-4 items-center justify-center rounded-full bg-navy-800 text-[9px] font-bold text-white">
                  {faNumber(advancedCount)}
                </span>
              ) : null}
            </Button>

            {hasAnyFilter ? (
              <button
                type="button"
                onClick={onReset}
                className="cursor-pointer rounded-lg px-2 py-1.5 text-[11px] font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800"
              >
                پاک کردن همه فیلترها
              </button>
            ) : null}

            <div className="ms-auto flex items-center gap-2">
              <span className="hidden text-[11px] text-muted sm:inline">
                {faNumber(resultCount)} از {faNumber(totalCount)} فایل
              </span>
              <Select
                aria-label="مرتب‌سازی فایل‌ها"
                value={filters.sort}
                onChange={(event) => onChange({ ...filters, sort: event.target.value })}
                options={SORT_OPTIONS}
                wrapperClassName="w-[132px]"
              />
              <div
                className="inline-flex items-center rounded-control border border-line bg-ivory-50 p-1"
                role="group"
                aria-label="نوع نمایش"
              >
                <button
                  type="button"
                  onClick={() => onViewChange("grid")}
                  aria-label="نمایش شبکه‌ای"
                  aria-pressed={view === "grid"}
                  className={cn(
                    "inline-flex size-9 cursor-pointer items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800",
                    view === "grid"
                      ? "bg-white text-ink shadow-soft"
                      : "text-muted hover:text-ink",
                  )}
                >
                  <LayoutGrid className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onViewChange("list")}
                  aria-label="نمایش فهرستی"
                  aria-pressed={view === "list"}
                  className={cn(
                    "inline-flex size-9 cursor-pointer items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800",
                    view === "list"
                      ? "bg-white text-ink shadow-soft"
                      : "text-muted hover:text-ink",
                  )}
                >
                  <List className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {chips.length ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-line/80 pt-3">
              {chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => removeChip(chip.key)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-ivory-50 px-3 py-1.5 text-[11px] font-medium text-ink-soft transition-colors hover:border-navy-200 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800"
                  aria-label={`حذف فیلتر ${chip.label}`}
                >
                  <span>{chip.label}</span>
                  <X className="size-3 text-muted" aria-hidden="true" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </Card>

      <Modal
        open={advancedOpen}
        onClose={() => setAdvancedOpen(false)}
        title="فیلترهای بیشتر"
        description="بازه متراژ، سقف بودجه و حداقل تعداد اتاق را دقیق‌تر مشخص کنید."
        size="md"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button type="button" variant="ghost" size="sm" onClick={clearAdvanced}>
              پاک کردن این فیلترها
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setAdvancedOpen(false)}
              >
                انصراف
              </Button>
              <Button type="button" size="sm" onClick={applyAdvanced}>
                اعمال فیلتر
              </Button>
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <NumberInput
            label="حداقل متراژ (متر مربع)"
            value={advanced.minArea}
            onChange={(value) => setAdvanced((previous) => ({ ...previous, minArea: value }))}
            error={errors.minArea}
            placeholder="مثلاً ۱۰۰"
          />
          <NumberInput
            label="حداکثر متراژ (متر مربع)"
            value={advanced.maxArea}
            onChange={(value) => setAdvanced((previous) => ({ ...previous, maxArea: value }))}
            error={errors.maxArea}
            placeholder="مثلاً ۲۰۰"
          />
          <NumberInput
            label="حداکثر قیمت / ودیعه (تومان)"
            value={advanced.maxBudget}
            onChange={(value) => setAdvanced((previous) => ({ ...previous, maxBudget: value }))}
            placeholder="مثلاً ۱۵٬۰۰۰٬۰۰۰٬۰۰۰"
          />
          <Select
            label="حداقل تعداد اتاق"
            value={String(advanced.minBedrooms || 0)}
            onChange={(event) =>
              setAdvanced((previous) => ({
                ...previous,
                minBedrooms: Number(event.target.value) || 0,
              }))
            }
            options={BEDROOM_OPTIONS}
          />
        </div>
        <p className="mt-4 rounded-xl bg-ivory-50 px-3.5 py-3 text-[11px] leading-6 text-muted">
          برای فایل‌های رهن و اجاره، سقف بودجه بر اساس مبلغ ودیعه سنجیده می‌شود.
        </p>
      </Modal>
    </>
  );
}
