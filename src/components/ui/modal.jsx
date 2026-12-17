"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

const SIZE_CLASSES = {
  sm: "sm:max-w-md",
  md: "sm:max-w-xl",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-3xl",
  full: "sm:max-w-5xl",
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  hideClose = false,
  className,
  bodyClassName,
  footerClassName,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="mf-modal"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
    >
      {open ? (
        <div
          className="flex h-dvh w-screen items-end justify-center sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose?.();
          }}
        >
          <div
            className={cn(
              "relative flex max-h-[92dvh] w-full animate-fade-up flex-col overflow-hidden rounded-t-panel border border-line bg-white text-ink shadow-pop sm:rounded-panel",
              SIZE_CLASSES[size] || SIZE_CLASSES.md,
              className,
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-line bg-white px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <h2 id={titleId} className="text-lg font-bold tracking-[-0.01em] text-ink">
                  {title}
                </h2>
                {description ? (
                  <p id={descriptionId} className="mt-1 text-xs leading-6 text-muted">
                    {description}
                  </p>
                ) : null}
              </div>
              {!hideClose ? (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="بستن پنجره"
                  className="-me-1 inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted transition-colors hover:bg-ivory-100 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <div
              className={cn(
                "mf-scrollbar min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6",
                bodyClassName,
              )}
            >
              {children}
            </div>
            {footer ? (
              <div
                className={cn(
                  "border-t border-line bg-ivory-25 px-5 py-4 sm:px-6",
                  footerClassName,
                )}
              >
                {footer}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
