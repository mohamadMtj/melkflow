"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

export function LoginForm({ nextPath = "/dashboard" }) {
  const router = useRouter();
  const { syncAuthSession, refreshAuth } = useAppState();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setErrorMessage(
          payload?.error?.message || "ورود ناموفق بود. لطفاً ایمیل و رمز عبور را بررسی کنید.",
        );
        return;
      }

      syncAuthSession(payload);
      await refreshAuth();
      toast({
        title: "ورود موفق",
        description: `خوش آمدید، ${payload?.user?.name || "همکار گرامی"}.`,
        tone: "success",
      });
      router.push(nextPath);
      router.refresh();
    } catch {
      setErrorMessage("ارتباط با سرور برقرار نشد. لطفاً دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="p-6 sm:p-8">
      <div className="space-y-1.5">
        <h1 className="text-xl font-extrabold text-ink">ورود به حساب کاربری</h1>
        <p className="text-xs leading-6 text-muted">
          با ایمیل و رمز عبور اختصاصی خود وارد فضای کاری ملک‌فلو شوید.
        </p>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-2xl border border-danger-line bg-danger-soft p-3.5 text-xs leading-6 text-danger"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <Input
          label="ایمیل حساب کاربری"
          type="email"
          icon={Mail}
          required
          dir="ltr"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@agency.ir"
        />

        <Input
          label="رمز عبور"
          type="password"
          icon={Lock}
          required
          dir="ltr"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="••••••••"
        />

        <div className="flex items-center justify-end pt-1">
          <Link
            href="/forgot-password"
            className="text-xs font-semibold text-navy-700 hover:text-navy-900 hover:underline"
          >
            فراموشی رمز عبور؟
          </Link>
        </div>

        <Button type="submit" className="w-full" size="lg" loading={loading} iconEnd={ArrowLeft}>
          ورود به فضای کاری
        </Button>
      </form>

      <div className="mt-6 rounded-2xl border border-line bg-ivory-50 p-3.5 text-xs leading-6 text-muted">
        حساب‌های کاربری در ملک‌فلو اختصاصی هستند و عضویت مشاوران جدید فقط از طریق دعوت‌نامه
        مالک یا مدیر فضای کاری انجام می‌شود.
      </div>
    </Card>
  );
}
