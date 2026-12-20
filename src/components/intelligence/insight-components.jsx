"use client";

import { ArrowLeft, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { BASIS_META } from "@/lib/intelligence/constants";
import { cn } from "@/lib/cn";
import { faNumber } from "@/lib/format";

export function OverviewKpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "navy",
  restricted = false,
  onClick,
}) {
  const toneRing = {
    navy: "text-navy-700 bg-navy-50",
    danger: "text-danger bg-danger-soft",
    warning: "text-warning bg-warning-soft",
    info: "text-info bg-info-soft",
    success: "text-success bg-success-soft",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={restricted}
      className={cn(
        "group flex h-full w-full flex-col justify-between rounded-card border border-line bg-white p-4 text-start shadow-card transition-all",
        restricted
          ? "cursor-not-allowed opacity-65"
          : "hover:border-navy-200 hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800",
      )}
    >
      <div className="flex w-full items-start justify-between gap-2">
        <span className="text-xs font-semibold text-muted">{label}</span>
        {Icon ? (
          <span
            className={cn(
              "inline-flex size-8 shrink-0 items-center justify-center rounded-xl",
              toneRing[tone] || toneRing.navy,
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <div className="mt-3 space-y-1">
        <p className="text-2xl font-extrabold leading-none text-ink">
          {restricted ? "—" : faNumber(value)}
        </p>
        <p className="text-[11px] text-muted">
          {restricted ? "بدون مجوز دسترسی" : hint}
        </p>
      </div>
    </button>
  );
}

export function BasisTag({ basis }) {
  const meta = BASIS_META[basis];
  if (!meta) return null;
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function ReasonList({ reasons = [], title = "چرا این تحلیل نمایش داده شده است؟" }) {
  if (!reasons.length) return null;
  return (
    <div className="space-y-1.5 rounded-xl bg-ivory-25 px-3.5 py-2.5 text-xs">
      <p className="flex items-center gap-1.5 font-bold text-ink">
        <Info className="size-3.5 text-navy-600" aria-hidden="true" />
        {title}
      </p>
      <ul className="space-y-1 ps-4 text-ink-soft list-disc">
        {reasons.map((reason, idx) => {
          const isObj = typeof reason === "object" && reason !== null;
          const label = isObj ? reason.label : String(reason);
          const points = isObj && reason.points ? reason.points : null;
          return (
            <li key={reason.code || idx} className="leading-5">
              <span>{label}</span>
              {points ? (
                <span className="ms-1.5 text-[10px] font-bold text-navy-700">
                  (+{faNumber(points)} امتیاز)
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function NextActionBox({ text }) {
  if (!text) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-navy-100 bg-navy-25 px-3 py-2 text-xs text-navy-900">
      <ArrowLeft className="mt-0.5 size-3.5 shrink-0 text-navy-700" aria-hidden="true" />
      <p className="leading-5">
        <span className="font-bold">اقدام پیشنهادی: </span>
        {text}
      </p>
    </div>
  );
}
