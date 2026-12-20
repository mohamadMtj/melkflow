"use client";

import { Badge } from "@/components/ui/badge";
import { PERSON_ROLE_META } from "@/data/constants";
import { cn } from "@/lib/cn";

export function PersonRoleBadges({
  roles = [],
  showProvenance = false,
  emptyLabel = null,
  className,
}) {
  if (!Array.isArray(roles) || roles.length === 0) {
    if (!emptyLabel) return null;
    return <span className={cn("text-xs text-muted", className)}>{emptyLabel}</span>;
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {roles.map((entry) => {
        const roleKey = typeof entry === "string" ? entry : entry.role;
        const source = typeof entry === "object" ? entry.source || "manual" : "manual";
        const meta = PERSON_ROLE_META[roleKey];
        if (!meta) return null;
        const isInferred = source === "inferred";
        return (
          <Badge
            key={entry.id || roleKey}
            tone={meta.tone}
            title={
              isInferred
                ? "نقش استنباط‌شده از نیازمندی قبلی — نیاز به تأیید دستی"
                : "نقش تأییدشده"
            }
          >
            {meta.label}
            {showProvenance && isInferred ? (
              <span className="ms-0.5 text-[10px] font-medium opacity-80">(استنباطی)</span>
            ) : null}
          </Badge>
        );
      })}
    </div>
  );
}
