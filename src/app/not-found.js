import { ArrowLeft, Home } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-12">
      <div className="w-full max-w-lg rounded-panel border border-line bg-white p-8 text-center shadow-card sm:p-12">
        <div className="flex justify-center">
          <Logo href="/dashboard" />
        </div>
        <p className="mt-10 text-xs font-bold tracking-[0.2em] text-amber-700">۴۰۴</p>
        <h1 className="mt-2 text-2xl font-extrabold text-ink">این صفحه پیدا نشد</h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-muted">
          ممکن است نشانی را اشتباه وارد کرده باشید یا این صفحه در فضای کاری شما وجود نداشته
          باشد.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
          <Button href="/dashboard" icon={Home}>
            بازگشت به داشبورد
          </Button>
          <Button href="/properties" variant="secondary" icon={ArrowLeft}>
            فهرست فایل‌ها
          </Button>
        </div>
      </div>
    </main>
  );
}
