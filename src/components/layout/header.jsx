"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock3,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings2,
  UserRound,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { TEAM_ROLE_META } from "@/data/constants";
import { todayKey } from "@/lib/dates";
import {
  getFollowupShortDueLabel,
  getPendingFollowups,
} from "@/lib/followups";
import { faNumber } from "@/lib/format";
import { useAppState } from "@/providers/app-provider";

export function Header({ onOpenSidebar }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const { currentUser, followups, customers, preferences, clearAuthSession } = useAppState();

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } catch {
      // Even if the network request fails, clear client state and return to login.
    } finally {
      clearAuthSession();
      router.push("/login");
      router.refresh();
    }
  }

  const dueFollowups = getPendingFollowups(followups)
    .filter((followup) => followup.dueDate <= todayKey())
    .slice(0, 3);
  const dueCount = getPendingFollowups(followups).filter(
    (followup) => followup.dueDate <= todayKey(),
  ).length;

  const notificationItems = dueFollowups.map((followup) => {
    const customer = customers.find((item) => item.id === followup.customerId);
    return {
      label: followup.title,
      description: [customer?.name, getFollowupShortDueLabel(followup)]
        .filter(Boolean)
        .join(" · "),
      icon: Clock3,
      href: "/follow-ups",
    };
  });

  if (!notificationItems.length) {
    notificationItems.push({
      label: "پیگیری سررسیدشده‌ای ندارید",
      description: "فهرست پیگیری‌های شما به‌روز است.",
      icon: CheckCircle2,
      disabled: true,
    });
  }
  notificationItems.push({
    label: "مشاهده همه پیگیری‌ها",
    icon: CalendarClock,
    href: "/follow-ups",
    dividerBefore: true,
  });

  const userMenuItems = [
    {
      label: "پروفایل من",
      description: "ویرایش اطلاعات شخصی",
      icon: UserRound,
      href: "/settings?tab=profile",
    },
    {
      label: "تنظیمات فضای کاری",
      description: "اطلاعات دفتر و ترجیحات",
      icon: Settings2,
      href: "/settings?tab=workspace",
    },
    {
      label: "خروج از حساب",
      icon: LogOut,
      tone: "danger",
      dividerBefore: true,
      onClick: handleLogout,
    },
  ];

  function handleSearch(event) {
    event.preventDefault();
    const value = query.trim();
    router.push(value ? `/properties?q=${encodeURIComponent(value)}` : "/properties");
  }

  const showBellBadge = preferences.pushFollowUpReminders && dueCount > 0;

  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-ivory-50/90 backdrop-blur-md">
      <div className="flex h-[68px] items-center gap-2.5 px-4 sm:gap-3 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-ink-soft transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 lg:hidden"
          aria-label="باز کردن منو"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>

        <div className="lg:hidden">
          <Logo href="/dashboard" subtitle={false} />
        </div>

        <form onSubmit={handleSearch} role="search" className="hidden w-full max-w-[340px] md:block">
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="جستجو در فایل‌های ملکی..."
              aria-label="جستجو در فایل‌های ملکی"
              className="h-10 w-full rounded-control border border-line bg-white/80 pe-3 ps-10 text-xs text-ink shadow-soft placeholder:text-muted/80 transition-[border-color,background-color] focus:border-navy-600 focus:bg-white focus:outline-none focus:ring-4 focus:ring-navy-800/10"
            />
          </div>
        </form>

        <div className="ms-auto flex items-center gap-1.5 sm:gap-2">
          <div className="hidden sm:block">
            <Button
              href="/properties/new"
              size="sm"
              icon={Plus}
            >
              ثبت ملک
            </Button>
          </div>
          <Link
            href="/properties/new"
            aria-label="ثبت ملک جدید"
            className="inline-flex size-10 items-center justify-center rounded-xl bg-primary text-white shadow-soft transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2 sm:hidden"
          >
            <Plus className="size-4" aria-hidden="true" />
          </Link>

          <DropdownMenu
            triggerLabel="اعلان‌ها"
            triggerClassName="relative inline-flex size-10 items-center justify-center text-ink-soft hover:bg-white hover:text-ink"
            items={notificationItems}
            trigger={
              <>
                <Bell className="size-[19px]" aria-hidden="true" />
                {showBellBadge ? (
                  <span className="absolute end-1 top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 py-0.5 text-[9px] font-extrabold leading-none text-navy-900">
                    {faNumber(dueCount)}
                  </span>
                ) : null}
              </>
            }
          />

          <DropdownMenu
            triggerLabel="منوی کاربر"
            triggerClassName="flex items-center gap-2 rounded-control p-1 transition-colors hover:bg-white xl:pe-2"
            items={userMenuItems}
            trigger={
              <>
                <Avatar name={currentUser?.name || "کاربر"} size="sm" />
                <span className="hidden text-start xl:block">
                  <span className="block text-xs font-semibold leading-4 text-ink">
                    {currentUser?.name || "کاربر"}
                  </span>
                  <span className="mt-0.5 block text-[10px] leading-3 text-muted">
                    {TEAM_ROLE_META[currentUser?.role]?.label || "عضو تیم"}
                  </span>
                </span>
                <ChevronDown className="hidden size-3.5 text-muted xl:block" aria-hidden="true" />
              </>
            }
          />
        </div>
      </div>
    </header>
  );
}
