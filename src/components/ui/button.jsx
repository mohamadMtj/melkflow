import Link from "next/link";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

const VARIANT_CLASSES = {
  primary:
    "bg-primary text-white shadow-soft hover:bg-primary-hover active:bg-navy-900",
  accent:
    "bg-accent text-accent-ink shadow-soft hover:bg-accent-hover active:bg-amber-600",
  secondary:
    "border border-line-strong bg-white text-ink shadow-soft hover:border-navy-300 hover:bg-ivory-50 active:bg-ivory-100",
  subtle: "bg-navy-50 text-navy-800 hover:bg-navy-100 active:bg-navy-200",
  ghost: "text-ink hover:bg-navy-800/5 active:bg-navy-800/10",
  danger: "bg-danger text-white shadow-soft hover:bg-danger/90 active:brightness-95",
};

const SIZE_CLASSES = {
  sm: "h-9 gap-1.5 px-3 text-xs",
  md: "h-11 gap-2 px-4 text-sm",
  lg: "h-12 gap-2 px-5 text-[15px]",
  icon: "size-10 p-0",
  iconSm: "size-9 p-0",
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  href,
  icon: Icon,
  iconEnd: IconEnd,
  loading = false,
  className,
  type = "button",
  disabled = false,
  ...props
}) {
  const classes = cn(
    "inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-control font-semibold leading-none transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
    VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
    SIZE_CLASSES[size] || SIZE_CLASSES.md,
    className,
  );

  const content = (
    <>
      {loading ? (
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      ) : Icon ? (
        <Icon className="size-4" aria-hidden="true" />
      ) : null}
      {children ? <span>{children}</span> : null}
      {IconEnd && !loading ? <IconEnd className="size-4" aria-hidden="true" /> : null}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={classes} {...props}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {content}
    </button>
  );
}
