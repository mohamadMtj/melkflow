import { cn } from "@/lib/cn";

export function Table({ children, caption, className, wrapperClassName }) {
  return (
    <div className={cn("mf-scrollbar w-full overflow-x-auto", wrapperClassName)}>
      <table className={cn("w-full min-w-[760px] text-start text-sm", className)}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        {children}
      </table>
    </div>
  );
}

export function THead({ children, className }) {
  return (
    <thead className={cn("bg-ivory-50/80 text-[11px] font-semibold text-muted", className)}>
      {children}
    </thead>
  );
}

export function TBody({ children, className }) {
  return <tbody className={cn("divide-y divide-line", className)}>{children}</tbody>;
}

export function TR({ children, className }) {
  return <tr className={cn("transition-colors hover:bg-ivory-25/70", className)}>{children}</tr>;
}

export function TH({ children, className, ...props }) {
  return (
    <th
      scope="col"
      className={cn("whitespace-nowrap px-4 py-3.5 text-start font-semibold", className)}
      {...props}
    >
      {children}
    </th>
  );
}

export function TD({ children, className, ...props }) {
  return (
    <td className={cn("px-4 py-4 align-middle text-ink-soft", className)} {...props}>
      {children}
    </td>
  );
}
