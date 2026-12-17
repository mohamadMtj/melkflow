"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form";

export function ResetPasswordForm({ token = "" }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");

    if (!token) {
      setErrorMessage("توکن بازیابی رمز عبور در لینک وجود ندارد.");
      return;
    }
    if (password.length < 8) {
      setErrorMessage("رمز عبور جدید باید حداقل ۸ کاراکتر باشد.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("تکرار رمز عبور با رمز جدید یکسان نیست.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setErrorMessage(payload?.error?.message || "تغییر رمز عبور ناموفق بود.");
        return;
      }

      setDone(true);
    } catch {
      setErrorMessage("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="p-6 sm:p-8">
      <div className="space-y-1.5">
        <h1 className="text-xl font-extrabold text-ink">تنظیم رمز عبور جدید</h1>
        <p className="text-xs leading-6 text-muted">
          رمز عبور جدید خود را با حداقل ۸ کاراکتر وارد کنید.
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

      {done ? (
        <div className="mt-6 space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border border-success-line bg-success-soft p-4 text-xs leading-6 text-success">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">رمز عبور با موفقیت تغییر کرد</p>
              <p className="mt-1">اکنون می‌توانید با رمز جدید وارد حساب کاربری خود شوید.</p>
            </div>
          </div>
          <Button href="/login" className="w-full" icon={ArrowRight}>
            ورود به حساب کاربری
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <Input
            label="رمز عبور جدید"
            type="password"
            icon={Lock}
            required
            dir="ltr"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
          />
          <Input
            label="تکرار رمز عبور جدید"
            type="password"
            icon={Lock}
            required
            dir="ltr"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="••••••••"
          />
          <Button type="submit" className="w-full" size="lg" loading={loading}>
            ذخیره رمز عبور جدید
          </Button>
          <div className="text-center">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 hover:underline"
            >
              <ArrowRight className="size-3.5" aria-hidden="true" />
              بازگشت به ورود
            </Link>
          </div>
        </form>
      )}
    </Card>
  );
}
