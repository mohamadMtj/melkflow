"use client";

import { useEffect, useRef, useState } from "react";
import { Header } from "./header";
import { SidebarContent } from "./sidebar";

export function AppShell({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const panelRef = useRef(null);
  const closeButtonRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    function handleViewportChange(event) {
      if (event.matches) setSidebarOpen(false);
    }
    mediaQuery.addEventListener("change", handleViewportChange);
    return () => mediaQuery.removeEventListener("change", handleViewportChange);
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return undefined;

    previousFocusRef.current = document.activeElement;
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setSidebarOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(
        panelRef.current?.querySelectorAll(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) || [],
      ).filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.documentElement.style.overflow = previousOverflow;
      if (previousFocusRef.current instanceof HTMLElement) {
        previousFocusRef.current.focus();
      }
    };
  }, [sidebarOpen]);

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[120] focus:rounded-control focus:bg-navy-800 focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-white focus:shadow-pop"
      >
        رفتن به محتوای اصلی
      </a>

      <aside className="fixed inset-y-0 start-0 z-40 hidden w-[272px] overflow-hidden bg-navy-900 lg:flex lg:flex-col">
        <div className="mf-sidebar-glow pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative flex min-h-0 flex-1 flex-col">
          <SidebarContent />
        </div>
      </aside>

      <div
        className="min-h-dvh min-w-0 lg:ps-[272px]"
        aria-hidden={sidebarOpen || undefined}
        inert={sidebarOpen ? true : undefined}
      >
        <Header onOpenSidebar={() => setSidebarOpen(true)} />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full min-w-0 max-w-[1480px] px-4 pb-12 pt-6 outline-none sm:px-6 lg:px-8 lg:pt-8"
        >
          {children}
        </main>
      </div>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-[70] overflow-hidden lg:hidden">
          <button
            type="button"
            aria-label="بستن منوی کناری"
            onClick={() => setSidebarOpen(false)}
            className="absolute inset-0 h-full w-full cursor-pointer bg-navy-950/60 backdrop-blur-sm"
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="منوی اصلی"
            className="mf-sidebar-glow absolute inset-y-0 start-0 flex w-[292px] max-w-[86vw] animate-slide-in flex-col overflow-hidden bg-navy-900 shadow-pop"
          >
            <SidebarContent
              isMobile
              onClose={() => setSidebarOpen(false)}
              onNavigate={() => setSidebarOpen(false)}
              closeButtonRef={closeButtonRef}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
