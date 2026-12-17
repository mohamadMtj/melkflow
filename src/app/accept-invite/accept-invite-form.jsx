"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  Phone,
  UserCheck,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

export function AcceptInviteForm({
  token = "",
  inviteState = "new_user",
  workspaceName = null,
  currentUserEmail = null,
}) {
  const router = useRouter();
  const { syncAuthSession, refreshAuth } = useAppState();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [requiresLogin, setRequiresLogin] = useState(false);

  const isInvalid = inviteState === "missing_token" || inviteState === "invalid_or_expired";
  const isNewUser = inviteState === "new_user";
  const needsExistingLogin =
    inviteState === "existing_user_needs_login" || inviteState === "existing_user_wrong_account";
  const isExistingReady = inviteState === "existing_user_ready";

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");
    setFieldErrors({});
    setRequiresLogin(false);

    if (!token) {
      setErrorMessage("توکن دعوت‌نامه نامعتبر یا ناقص است.");
      return;
    }

    if (isNewUser) {
      const nextErrors = {};
      if (name.trim().length < 2) {
        nextErrors.name = "نام و نام خانوادگی باید حداقل ۲ کاراکتر باشد.";
      }
      if (password.length < 8) {
        nextErrors.password = "رمز عبور باید حداقل ۸ کاراکتر باشد.";
      }
      if (Object.keys(nextErrors).length > 0) {
        setFieldErrors(nextErrors);
        return;
      }
    }

    setLoading(true);
    try {
      const response = await fetch("/api/team/accept-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(
          isExistingReady
            ? { token }
            : {
                token,
                name: name.trim(),
                phone: phone.trim() || undefined,
                password,
              },
        ),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 401 || payload?.error?.code === "AUTH_REQUIRED_FOR_EXISTING_USER") {
          setRequiresLogin(true);
        }
        const serverFieldErrors = payload?.error?.details?.fieldErrors;
        if (serverFieldErrors) {
          setFieldErrors({
            ...(serverFieldErrors.name?.[0] ? { name: "نام و نام خانوادگی معتبر نیست." } : {}),
            ...(serverFieldErrors.password?.[0]
              ? { password: "رمز عبور باید حداقل ۸ کاراکتر باشد." }
              : {}),
            ...(serverFieldErrors.phone?.[0] ? { phone: "شماره تماس معتبر نیست." } : {}),
          });
        }
        setErrorMessage(payload?.error?.message || "پذیرش دعوت‌نامه ناموفق بود.");
        return;
      }

      syncAuthSession(payload);
      await refreshAuth();
      toast({
        title: "عضویت فعال شد",
        description: `به فضای کاری «${payload?.workspace?.name || "ملک‌فلو"}» خوش آمدید.`,
        tone: "success",
      });
      router.push("/dashboard");
      router.refresh();
    } catch {
      setErrorMessage("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  }

  const loginRedirectUrl = `/login?next=${encodeURIComponent(`/accept-invite?token=${token}`)}`;

  if (isInvalid) {
    return (
      <Card className="p-6 sm:p-8">
        <div className="space-y-2">
          <h1 className="text-xl font-extrabold text-ink">لینک دعوت معتبر نیست</h1>
          <p className="text-xs leading-6 text-muted">
            {inviteState === "missing_token"
              ? "توکن دعوت‌نامه در نشانی صفحه وجود ندارد."
              : "این دعوت‌نامه منقضی شده، باطل شده یا قبلاً استفاده شده است. از مالک یا مدیر دفتر بخواهید لینک جدید ارسال کند."}
          </p>
        </div>
        <div className="mt-6">
          <Button href="/login" variant="secondary" className="w-full">
            بازگشت به صفحه ورود
          </Button>
        </div>
      </Card>
    );
  }

  if (needsExistingLogin) {
    return (
      <Card className="p-6 sm:p-8">
        <div className="space-y-2">
          <h1 className="text-xl font-extrabold text-ink">ورود برای پذیرش دعوت‌نامه</h1>
          <p className="text-xs leading-6 text-muted">
            {inviteState === "existing_user_wrong_account"
              ? `شما با ایمیل ${currentUserEmail} وارد شده‌اید، اما این دعوت‌نامه برای حساب کاربری دیگری ارسال شده است. لطفاً با ایمیل دعوت‌شده وارد شوید.`
              : `برای پیوستن به فضای کاری${workspaceName ? ` «${workspaceName}»` : ""}، ابتدا با حساب کاربری خود وارد شوید.`}
          </p>
        </div>
        <div className="mt-6">
          <Button href={loginRedirectUrl} className="w-full" iconEnd={ArrowLeft}>
            ورود به حساب کاربری
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-6 sm:p-8">
      <div className="space-y-1.5">
        <h1 className="text-xl font-extrabold text-ink">پذیرش دعوت‌نامه عضویت</h1>
        <p className="text-xs leading-6 text-muted">
          {isExistingReady
            ? `شما با ایمیل ${currentUserEmail} وارد شده‌اید. برای پیوستن به فضای کاری${workspaceName ? ` «${workspaceName}»` : ""} تأیید کنید.`
            : `مشخصات و رمز عبور اختصاصی خود را برای فعال‌سازی حساب مشاور${workspaceName ? ` در «${workspaceName}»` : ""} ثبت کنید.`}
        </p>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="mt-5 space-y-2 rounded-2xl border border-danger-line bg-danger-soft p-3.5 text-xs leading-6 text-danger"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
          {requiresLogin ? (
            <Button href={loginRedirectUrl} variant="secondary" size="sm" className="w-full">
              ورود با حساب کاربری موجود
            </Button>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        {isNewUser ? (
          <>
            <Input
              label="نام و نام خانوادگی"
              icon={UserRound}
              required
              value={name}
              error={fieldErrors.name}
              onChange={(event) => setName(event.target.value)}
              placeholder="مثلاً مهرداد رضایی"
            />
            <Input
              label="شماره تماس"
              icon={Phone}
              optional
              dir="ltr"
              value={phone}
              error={fieldErrors.phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="09123456789"
            />
            <div className="relative">
              <Input
                label="رمز عبور اختصاصی (حداقل ۸ کاراکتر)"
                type={showPassword ? "text" : "password"}
                icon={Lock}
                required
                dir="ltr"
                autoComplete="new-password"
                value={password}
                error={fieldErrors.password}
                className="pe-11"
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "پنهان‌کردن رمز عبور" : "نمایش رمز عبور"}
                className="absolute end-3 top-[34px] inline-flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-ivory-100 hover:text-ink"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </>
        ) : null}

        <Button
          type="submit"
          className="w-full"
          size="lg"
          loading={loading}
          icon={isExistingReady ? UserCheck : undefined}
          iconEnd={isNewUser ? ArrowLeft : undefined}
        >
          {isExistingReady ? "تأیید و پیوستن به فضای کاری" : "تکمیل ثبت‌نام و ورود"}
        </Button>
      </form>
    </Card>
  );
}
