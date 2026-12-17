import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { getAuthContext } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AuthLayout({ children }) {
  const context = await getAuthContext();
  if (context?.member?.status === "active") {
    redirect("/dashboard");
  }
  return (
    <div className="grid min-h-dvh lg:grid-cols-12">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-10 text-white lg:col-span-5 lg:flex">
        <div className="mf-auth-pattern pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative z-10">
          <Logo tone="light" href="/login" />
        </div>
        <div className="relative z-10 space-y-4">
          <span className="inline-flex rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-300">
            فضای کاری اختصاصی مشاوران املاک
          </span>
          <h2 className="text-3xl font-extrabold leading-snug">
            مدیریت فایل‌ها، مشتریان و تطبیق هوشمند در یک محیط یکپارچه
          </h2>
          <p className="max-w-md text-sm leading-7 text-white/70">
            با ملک‌فلو فایل‌های ملکی را سریع ثبت کنید، نیاز مشتریان را دقیق بسنجید و لینک
            اختصاصی و حرفه‌ای برای هر ملک ارسال کنید.
          </p>
        </div>
        <p className="relative z-10 text-xs text-white/45">
          ملک‌فلو · نسخه نمایشی فضای کاری
        </p>
      </div>

      <main className="flex items-center justify-center bg-background px-4 py-10 sm:px-6 lg:col-span-7">
        <div className="w-full max-w-md space-y-6">
          <div className="flex justify-center lg:hidden">
            <Logo tone="dark" href="/login" />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
