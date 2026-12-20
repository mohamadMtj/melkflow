import { cn } from "@/lib/cn";

const TONE_CLASSES = {
  neutral: "border-line bg-ivory-100 text-ink-soft",
  success: "border-success-line bg-success-soft text-success",
  warning: "border-warning-line bg-warning-soft text-warning",
  danger: "border-danger-line bg-danger-soft text-danger",
  info: "border-info-line bg-info-soft text-info",
  navy: "border-navy-100 bg-navy-50 text-navy-700",
  accent: "border-amber-200 bg-amber-50 text-amber-900",
};

export function Badge({ tone = "neutral", dot = false, className, children, ...props }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
        TONE_CLASSES[tone] || TONE_CLASSES.neutral,
        className,
      )}
      {...props}
    >
      {dot ? <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" /> : null}
      <span className="inline-flex min-w-0 items-center gap-1 truncate [&>svg]:shrink-0">
        {children}
      </span>
    </span>
  );
}
