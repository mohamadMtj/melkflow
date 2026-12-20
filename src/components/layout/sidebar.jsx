"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarClock,
  Handshake,
  LayoutDashboard,
  MapPinCheck,
  Settings2,
  Sparkles,
  Target,
  UserCog,
  UsersRound,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/cn";
import { faNumber } from "@/lib/format";
import { TEAM_ROLE_META } from "@/data/constants";
import { useAppState } from "@/providers/app-provider";

const NAV_SECTIONS = [
  {
    label: "فضای کاری",
    items: [
      { href: "/dashboard", label: "داشبورد", icon: LayoutDashboard },
      { href: "/intelligence", label: "هوش ملک‌فلو", icon: Sparkles },
      { href: "/properties", label: "فایل‌های ملکی", icon: Building2 },
      { href: "/customers", label: "افراد و مشتریان", icon: UsersRound },
      { href: "/visits", label: "بازدیدها", icon: MapPinCheck },
      { href: "/transactions", label: "معاملات", icon: Handshake },
      { href: "/matching", label: "تطبیق هوشمند", icon: Target },
      { href: "/follow-ups", label: "پیگیری‌ها", icon: CalendarClock, badge: "followups" },
    ],
  },
  {
    label: "مدیریت",
    items: [
      { href: "/team", label: "تیم", icon: UserCog },
      { href: "/settings", label: "تنظیمات", icon: Settings2 },
    ],
  },
];

function isActivePath(pathname, href) {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarContent({ isMobile = false, onClose, onNavigate, closeButtonRef }) {
  const pathname = usePathname();
  const { workspace, currentUser, followupSummary, isAuthenticated } = useAppState();
  const dueFollowups = followupSummary?.dueCount || 0;

  return (
    <div
      className="relative flex h-full min-h-0 flex-col text-white"
      onClick={(event) => {
        if (onNavigate && event.target.closest("a")) onNavigate();
      }}
    >
      <div className="flex h-[76px] items-center justify-between gap-3 px-5">
        <Logo tone="light" href="/dashboard" subtitle={false} />
        {isMobile ? (
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            aria-label="بستن منو"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <nav
        className="mf-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto px-3 pb-5 pt-2"
        aria-label="ناوبری اصلی"
      >
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <p className="px-3 pb-2 text-[10px] font-semibold text-white/35">
              {section.label}
            </p>
            <div className="space-y-1">
              {section.items.map((item) => {
                const active = isActivePath(pathname, item.href);
                const Icon = item.icon;
                const badge = item.badge === "followups" && dueFollowups > 0 ? dueFollowups : 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-900",
                      active
                        ? "bg-white/[0.09] text-white"
                        : "text-white/60 hover:bg-white/[0.055] hover:text-white",
                    )}
                  >
                    {active ? (
                      <span
                        className="absolute inset-y-2 start-0 w-1 rounded-full bg-accent"
                        aria-hidden="true"
                      />
                    ) : null}
                    <Icon
                      className={cn(
                        "size-[18px] shrink-0 transition-colors",
                        active
                          ? "text-accent"
                          : "text-white/40 group-hover:text-white/75",
                      )}
                      aria-hidden="true"
                    />
                    <span className="flex-1">{item.label}</span>
                    {badge ? (
                      <span
                        className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-navy-900"
                        aria-label={`${faNumber(badge)} پیگیری سررسیدشده`}
                      >
                        {faNumber(badge)}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.045] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold text-white/40">فضای کاری</span>
            <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-2 py-0.5 text-[9px] font-bold text-amber-300">
              {isAuthenticated ? "حساب فعال" : "نسخه نمایشی"}
            </span>
          </div>
          <p className="mt-2 truncate text-sm font-bold text-white">{workspace?.name}</p>
          <p className="mt-1 truncate text-[11px] text-white/45">
            {currentUser?.name || "کاربر"} ·{" "}
            {TEAM_ROLE_META[currentUser?.role]?.label || "عضو تیم"}
          </p>
        </div>
      </div>
    </div>
  );
}
