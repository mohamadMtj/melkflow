"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { useToast } from "@/providers/toast-provider";

export default function ForgotPasswordPage() {
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (!email.trim()) return;
    setErrorMessage("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setErrorMessage(
          payload?.error?.message || "ارسال درخواست بازیابی ممکن نشد. لطفاً دوباره تلاش کنید.",
        );
        return;
      }

      setSent(true);
      toast({
        title: "درخواست بازیابی ثبت شد",
        description: "در صورت وجود حساب کاربری، دستورالعمل بازیابی به ایمیل شما ارسال می‌شود.",
        tone: "success",
      });
    } catch {
      setErrorMessage("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="p-6 sm:p-8">
      <div className="space-y-1.5">
        <h1 className="text-xl font-extrabold text-ink">بازیابی رمز عبور</h1>
        <p className="text-xs leading-6 text-muted">
          ایمیل ثبت‌شده در فضای کاری را وارد کنید تا لینک تنظیم رمز جدید ارسال شود.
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

      {sent ? (
        <div className="mt-6 space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border border-success-line bg-success-soft p-4 text-xs leading-6 text-success">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">درخواست بازیابی ثبت شد</p>
              <p className="mt-1">
                در صورت وجود حساب کاربری برای نشانی <span dir="ltr">{email}</span>، لینک بازیابی
                ارسال می‌شود.
              </p>
            </div>
          </div>
          <Button href="/login" variant="secondary" className="w-full" icon={ArrowRight}>
            بازگشت به صفحه ورود
          </Button>
        </div>
      ) : (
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

          <Button type="submit" className="w-full" size="lg" loading={loading}>
            ارسال لینک بازیابی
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
