"use client";

import { cn } from "@/lib/cn";
import { faNumber } from "@/lib/format";

export function Tabs({
  tabs = [],
  value,
  onChange,
  variant = "pill",
  ariaLabel = "تب‌ها",
  className,
}) {
  function handleKeyDown(event, index) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let nextIndex = index;
    if (event.key === "ArrowLeft") nextIndex = (index + 1) % tabs.length;
    if (event.key === "ArrowRight") nextIndex = (index - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = tabs.length - 1;
    onChange?.(tabs[nextIndex].value);
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        variant === "pill"
          ? "inline-flex max-w-full flex-wrap items-center gap-1 rounded-control border border-line bg-ivory-50 p-1"
          : "mf-scrollbar flex max-w-full items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-line",
        className,
      )}
    >
      {tabs.map((tab, index) => {
        const active = tab.value === value;
        const Icon = tab.icon;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange?.(tab.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2",
              variant === "pill"
                ? cn(
                    "h-9 px-3.5",
                    active
                      ? "bg-white text-ink shadow-soft ring-1 ring-line"
                      : "text-muted hover:bg-white/60 hover:text-ink",
                  )
                : cn(
                    "-mb-px h-11 rounded-none border-b-2 px-3.5",
                    active
                      ? "border-navy-800 text-ink"
                      : "border-transparent text-muted hover:text-ink",
                  ),
            )}
          >
            {Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
            <span>{tab.label}</span>
            {tab.count !== undefined ? (
              <span
                className={cn(
                  "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] leading-none",
                  active
                    ? variant === "pill"
                      ? "bg-navy-800 text-white"
                      : "bg-navy-50 text-navy-800"
                    : "bg-ivory-200 text-muted",
                )}
              >
                {faNumber(tab.count)}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
