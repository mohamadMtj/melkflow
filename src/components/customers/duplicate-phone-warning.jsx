"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatPhone } from "@/lib/format";
import { PersonRoleBadges } from "./person-role-badges";

export function DuplicatePhoneWarning({ phone, excludeCustomerId = null, enabled = true }) {
  const [matches, setMatches] = useState([]);
  const raw = String(phone || "").trim();
  const digitsCount = raw.replace(/\D/g, "").replace(/[۰-۹٠-٩]/g, "0").length;
  const isEligible = enabled && digitsCount >= 7;

  useEffect(() => {
    if (!isEligible) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      const params = new URLSearchParams();
      params.set("phone", raw);
      if (excludeCustomerId) params.set("excludeCustomerId", excludeCustomerId);
      const res = await apiFetch(`/api/customers/check-duplicate?${params.toString()}`);
      if (!cancelled && res.ok) {
        setMatches(res.data?.matches || []);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [excludeCustomerId, isEligible, raw]);

  if (!isEligible || !matches.length) return null;

  return (
    <div
      role="status"
      className="rounded-xl border border-amber-300 bg-amber-50/90 p-3 text-xs text-ink-soft"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="font-bold text-amber-900">
            شماره مشابه در پرونده دیگری ثبت شده است (غیرمسدودکننده)
          </p>
          <p className="text-[11px] leading-5 text-amber-800/90">
            ممکن است شماره خانوادگی مشترک باشد. پیش از ثبت جدید، پرونده‌های زیر را بررسی کنید:
          </p>
          <ul className="space-y-1 pt-0.5">
            {matches.map((match) => (
              <li key={match.id} className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/customers/${match.id}`}
                  target="_blank"
                  className="font-bold text-navy-800 hover:underline"
                >
                  {match.name}
                </Link>
                <span className="text-[11px] text-muted" dir="ltr">
                  {formatPhone(match.phone)}
                </span>
                {match.archivedAt ? (
                  <span className="text-[10px] text-muted">(بایگانی‌شده)</span>
                ) : null}
                <PersonRoleBadges roles={match.roles} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
