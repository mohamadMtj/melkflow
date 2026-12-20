"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CalendarClock,
  ChevronDown,
  Handshake,
  History,
  KeyRound,
  MapPinCheck,
  MessageSquareText,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoading } from "@/components/ui/loading-state";
import { DEAL_TYPES, INTERACTION_TYPE_META, TIMELINE_SOURCE_META } from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { faNumber, formatJalaliDateTime } from "@/lib/format";

const SOURCE_ICONS = {
  interaction: MessageSquareText,
  visit: MapPinCheck,
  followup: CalendarClock,
  transaction: Handshake,
  property_relationship: KeyRound,
};

const FILTER_OPTIONS = [
  { value: "all", label: "همه رویدادها" },
  { value: "interaction", label: "تعاملات" },
  { value: "visit", label: "بازدیدها" },
  { value: "followup", label: "پیگیری‌ها" },
  { value: "transaction", label: "معاملات" },
  { value: "property_relationship", label: "مالکیت و سپرده‌گذاری" },
];

export function PersonTimeline({ customerId, refreshKey = 0 }) {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 30, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");

  const loadTimeline = useCallback(
    async (page = 1, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError("");

      const res = await apiFetch(
        `/api/customers/${customerId}/timeline?page=${page}&pageSize=30`,
      );
      if (!res.ok) {
        setError(res.message);
        if (!append) setItems([]);
      } else {
        const nextItems = res.data?.items || [];
        setItems((prev) => (append ? [...prev, ...nextItems] : nextItems));
        setPagination(
          res.data?.pagination || {
            page,
            pageSize: 30,
            total: nextItems.length,
            totalPages: 1,
          },
        );
      }

      setLoading(false);
      setLoadingMore(false);
    },
    [customerId],
  );

  useEffect(() => {
    queueMicrotask(() => {
      loadTimeline(1, false);
    });
  }, [loadTimeline, refreshKey]);

  const visibleItems = useMemo(() => {
    if (sourceFilter === "all") return items;
    return items.filter((item) => item.sourceType === sourceFilter);
  }, [items, sourceFilter]);

  const remaining = Math.max(0, pagination.total - items.length);

  return (
    <Card className="p-5 sm:p-6 space-y-5">
      <CardHeader className="pb-0">
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div>
            <CardTitle className="flex items-center gap-2">
              <History className="size-4 text-navy-700" aria-hidden="true" />
              خط زمانی کامل شخص
            </CardTitle>
            <CardDescription>
              تماس‌ها، جلسات، بازدیدها، پیگیری‌ها، معاملات و تغییرات مالکیت به‌ترتیب زمانی
            </CardDescription>
          </div>
          <Button
            size="sm"
            variant="ghost"
            icon={RefreshCw}
            onClick={() => loadTimeline(1, false)}
          >
            به‌روزرسانی
          </Button>
        </div>
      </CardHeader>

      <div className="flex flex-wrap gap-1.5">
        {FILTER_OPTIONS.map((opt) => {
          const active = sourceFilter === opt.value;
          const count =
            opt.value === "all"
              ? items.length
              : items.filter((i) => i.sourceType === opt.value).length;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setSourceFilter(opt.value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "border-navy-800 bg-navy-800 text-white"
                  : "border-line bg-white text-ink-soft hover:bg-ivory-50"
              }`}
            >
              {opt.label} ({faNumber(count)})
            </button>
          );
        })}
      </div>

      {loading ? (
        <PageLoading label="در حال دریافت خط زمانی..." />
      ) : error ? (
        <EmptyState icon={History} title="دریافت خط زمانی ممکن نشد" description={error} />
      ) : visibleItems.length ? (
        <div className="space-y-4">
          <ol className="relative space-y-4 before:absolute before:inset-y-2 before:start-4 before:w-px before:bg-line">
            {visibleItems.map((ev) => {
              const Icon = SOURCE_ICONS[ev.sourceType] || MessageSquareText;
              const sourceMeta = TIMELINE_SOURCE_META[ev.sourceType] || {
                label: ev.sourceType,
                tone: "neutral",
              };
              const interactionMeta =
                ev.sourceType === "interaction" ? INTERACTION_TYPE_META[ev.eventType] : null;
              return (
                <li key={ev.id} className="relative flex gap-3.5 ps-0">
                  <span className="relative z-10 mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-white text-navy-700 shadow-xs">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 rounded-2xl border border-line bg-ivory-25 p-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={interactionMeta?.tone || sourceMeta.tone}>
                          {interactionMeta?.label || sourceMeta.label}
                        </Badge>
                        {ev.dealType ? (
                          <Badge tone="neutral">{DEAL_TYPES[ev.dealType] || ev.dealType}</Badge>
                        ) : null}
                        <span className="text-sm font-bold text-ink">{ev.title}</span>
                      </div>
                      <span className="text-[11px] text-muted">
                        {formatJalaliDateTime(ev.occurredAt)}
                      </span>
                    </div>

                    {ev.note ? (
                      <p className="text-xs leading-6 text-ink-soft whitespace-pre-line">{ev.note}</p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-muted">
                      {ev.property ? (
                        <Link
                          href={`/properties/${ev.property.id}`}
                          className="inline-flex items-center gap-1 font-semibold text-navy-800 hover:underline"
                        >
                          <Building2 className="size-3" aria-hidden="true" />
                          {ev.property.code ? `${ev.property.code} · ` : ""}
                          {ev.property.title}
                        </Link>
                      ) : null}
                      {ev.properties && ev.properties.length > 1 ? (
                        <span>
                          همراه با {faNumber(ev.properties.length - 1)} ملک دیگر در این بازدید
                        </span>
                      ) : null}
                      {ev.agent?.name ? <span>توسط: {ev.agent.name}</span> : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          {remaining > 0 ? (
            <div className="flex justify-center pt-1">
              <Button
                size="sm"
                variant="secondary"
                icon={ChevronDown}
                disabled={loadingMore}
                onClick={() => loadTimeline(pagination.page + 1, true)}
              >
                {loadingMore
                  ? "در حال بارگذاری..."
                  : `نمایش ${faNumber(Math.min(30, remaining))} رویداد قدیمی‌تر`}
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <EmptyState
          icon={History}
          title="رویدادی در این دسته‌بندی ثبت نشده است"
          description="با تغییر فیلتر یا ثبت تعامل، بازدید و معامله جدید، خط زمانی تکمیل می‌شود."
        />
      )}
    </Card>
  );
}
