import Link from "next/link";
import { cn } from "@/lib/cn";

export function LogoMark({ tone = "dark", className }) {
  return (
    <span
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-[13px] ring-1",
        tone === "light"
          ? "bg-white/10 ring-white/15"
          : "bg-navy-800 shadow-soft ring-navy-900/10",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="size-9" fill="none">
        <path
          d="M8.5 29.5V15.7L20 8.3l11.5 7.4v13.8"
          stroke="#F1ECE3"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M14.2 29.5V18.8L20 15.1l5.8 3.7v10.7H14.2Z" fill="#FFB020" />
        <path d="M18.3 29.5v-5.8h3.4v5.8" fill="#14213D" />
      </svg>
    </span>
  );
}

export function Logo({
  tone = "dark",
  href = "/dashboard",
  compact = false,
  className,
  subtitle = true,
}) {
  const content = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark tone={tone} />
      {!compact ? (
        <span className="flex flex-col items-start leading-none">
          <span
            className={cn(
              "text-[19px] font-extrabold tracking-[-0.02em]",
              tone === "light" ? "text-white" : "text-ink",
            )}
          >
            ملک‌فلو
          </span>
          {subtitle ? (
            <span
              className={cn(
                "mt-1.5 text-[8px] font-semibold tracking-[0.28em]",
                tone === "light" ? "text-white/45" : "text-muted",
              )}
              dir="ltr"
            >
              MELKFLOW
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );

  if (!href) return content;
  return (
    <Link
      href={href}
      aria-label="ملک‌فلو — صفحه اصلی"
      className="inline-flex rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2"
    >
      {content}
    </Link>
  );
}
