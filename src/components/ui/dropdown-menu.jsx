"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

export function DropdownMenu({
  trigger,
  items = [],
  align = "end",
  triggerLabel,
  triggerClassName,
  menuClassName,
  buttonProps = {},
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }

    function handleFocusIn(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("focusin", handleFocusIn);
    const frame = window.requestAnimationFrame(() => {
      const firstItem = menuRef.current?.querySelector('[role="menuitem"]:not([disabled])');
      firstItem?.focus();
    });

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("focusin", handleFocusIn);
      window.cancelAnimationFrame(frame);
    };
  }, [open]);

  function closeMenu({ restoreFocus = false } = {}) {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }

  function handleKeyDown(event) {
    if (!open) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu({ restoreFocus: true });
      return;
    }

    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const menuItems = Array.from(
      menuRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || [],
    );
    if (!menuItems.length) return;
    const currentIndex = menuItems.indexOf(document.activeElement);
    let nextIndex = currentIndex;
    if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = menuItems.length - 1;
    else if (event.key === "ArrowDown") nextIndex = (currentIndex + 1) % menuItems.length;
    else nextIndex = (currentIndex - 1 + menuItems.length) % menuItems.length;
    menuItems[nextIndex]?.focus();
  }

  const itemClasses = (item) =>
    cn(
      "flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2.5 text-start text-xs font-medium transition-colors hover:bg-ivory-50 focus:bg-ivory-50 focus:outline-none",
      item.tone === "danger" ? "text-danger" : "text-ink-soft",
      item.disabled && "pointer-events-none opacity-45",
    );

  return (
    <div
      ref={rootRef}
      className="relative inline-flex"
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={triggerLabel}
        onClick={() => setOpen((previous) => !previous)}
        className={cn(
          "inline-flex cursor-pointer items-center justify-center rounded-control transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2",
          triggerClassName,
        )}
        {...buttonProps}
      >
        {trigger}
      </button>

      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={triggerLabel}
          className={cn(
            "absolute top-full z-50 mt-2 min-w-[230px] animate-fade-up rounded-card border border-line bg-white p-1.5 shadow-pop",
            align === "start" ? "start-0" : "end-0",
            menuClassName,
          )}
        >
          {items.length ? (
            items.map((item, index) => {
              const Icon = item.icon;
              const content = (
                <>
                  {Icon ? (
                    <Icon
                      className={cn(
                        "mt-0.5 size-4 shrink-0",
                        item.tone === "danger" ? "text-danger" : "text-muted",
                      )}
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold leading-5">{item.label}</span>
                    {item.description ? (
                      <span className="mt-0.5 block text-[11px] font-normal leading-5 text-muted">
                        {item.description}
                      </span>
                    ) : null}
                  </span>
                </>
              );

              return (
                <Fragment key={`${item.label}-${index}`}>
                  {item.dividerBefore ? (
                    <span role="separator" className="my-1.5 block h-px bg-line" />
                  ) : null}
                  {item.href ? (
                    <Link
                      href={item.href}
                      role="menuitem"
                      className={itemClasses(item)}
                      onClick={() => closeMenu()}
                    >
                      {content}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      className={itemClasses(item)}
                      onClick={() => {
                        item.onClick?.();
                        closeMenu();
                      }}
                    >
                      {content}
                    </button>
                  )}
                </Fragment>
              );
            })
          ) : (
            <p className="px-3 py-4 text-center text-xs text-muted">موردی برای نمایش نیست.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
