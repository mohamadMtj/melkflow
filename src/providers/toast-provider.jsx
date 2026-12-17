"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, CircleAlert, Info, X } from "lucide-react";
import { cn } from "@/lib/cn";

const ToastContext = createContext(null);

const TONE_META = {
  success: {
    icon: CheckCircle2,
    iconClass: "text-success",
    borderClass: "border-s-success",
  },
  error: {
    icon: CircleAlert,
    iconClass: "text-danger",
    borderClass: "border-s-danger",
  },
  info: {
    icon: Info,
    iconClass: "text-info",
    borderClass: "border-s-info",
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((previous) => previous.filter((toastItem) => toastItem.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  useEffect(() => {
    const activeTimers = timers.current;
    return () => {
      activeTimers.forEach((timer) => window.clearTimeout(timer));
      activeTimers.clear();
    };
  }, []);

  const toast = useCallback(
    ({ title, description, tone = "success", duration = 4500 }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((previous) => [...previous.slice(-2), { id, title, description, tone }]);
      const timer = window.setTimeout(() => {
        setToasts((previous) => previous.filter((toastItem) => toastItem.id !== id));
        timers.current.delete(id);
      }, duration);
      timers.current.set(id, timer);
      return id;
    },
    [],
  );

  const value = useMemo(() => ({ toast, dismiss }), [dismiss, toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[110] flex flex-col gap-2 sm:inset-x-auto sm:bottom-6 sm:start-6 sm:w-[360px]"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toastItem) => {
          const meta = TONE_META[toastItem.tone] || TONE_META.info;
          const Icon = meta.icon;
          return (
            <div
              key={toastItem.id}
              role={toastItem.tone === "error" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto flex animate-fade-up items-start gap-3 rounded-control border border-s-4 border-line bg-white p-3.5 shadow-pop",
                meta.borderClass,
              )}
            >
              <Icon className={cn("mt-0.5 size-5 shrink-0", meta.iconClass)} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{toastItem.title}</p>
                {toastItem.description ? (
                  <p className="mt-1 text-xs leading-5 text-muted">{toastItem.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toastItem.id)}
                className="-me-1 -mt-1 inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-ivory-100 hover:text-ink"
                aria-label="بستن پیام"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return context;
}
