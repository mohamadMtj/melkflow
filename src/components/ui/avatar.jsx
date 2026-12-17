import { cn } from "@/lib/cn";
import { getInitials } from "@/lib/format";

const SIZE_CLASSES = {
  xs: "size-6 text-[9px]",
  sm: "size-8 text-[10px]",
  md: "size-10 text-xs",
  lg: "size-12 text-sm",
  xl: "size-16 text-lg",
};

const TONE_CLASSES = [
  "bg-navy-100 text-navy-800",
  "bg-amber-100 text-amber-900",
  "bg-success-soft text-success",
  "bg-info-soft text-info",
  "bg-ivory-300 text-ink",
];

function getToneIndex(name = "") {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) % 9973;
  }
  return hash % TONE_CLASSES.length;
}

export function Avatar({ name = "", size = "md", className }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold leading-none ring-1 ring-navy-900/5",
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        TONE_CLASSES[getToneIndex(name)],
        className,
      )}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  );
}
