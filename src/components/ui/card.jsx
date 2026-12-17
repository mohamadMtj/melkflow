import { cn } from "@/lib/cn";

export function Card({ as: Component = "div", className, children, ...props }) {
  return (
    <Component
      className={cn(
        "rounded-card border border-line bg-white shadow-card",
        className,
      )}
      {...props}
    >
      {children}
    </Component>
  );
}

export function CardHeader({ className, children, ...props }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3", className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ as: Component = "h2", className, children, ...props }) {
  return (
    <Component className={cn("text-base font-bold text-ink", className)} {...props}>
      {children}
    </Component>
  );
}

export function CardDescription({ className, children, ...props }) {
  return (
    <p className={cn("mt-1 text-xs leading-6 text-muted", className)} {...props}>
      {children}
    </p>
  );
}
