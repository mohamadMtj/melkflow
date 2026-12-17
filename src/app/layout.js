import "./globals.css";
import { vazirmatn } from "./fonts";
import { AppProvider } from "@/providers/app-provider";
import { ToastProvider } from "@/providers/toast-provider";

export const dynamic = "force-dynamic";

export const metadata = {
  title: {
    default: "ملک‌فلو | فضای کاری حرفه‌ای مشاوران املاک",
    template: "%s | ملک‌فلو",
  },
  description:
    "ملک‌فلو فضای کاری خصوصی مشاوران املاک برای مدیریت فایل‌ها، مشتریان، تطبیق هوشمند و پیگیری‌ها است.",
  applicationName: "MelkFlow",
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F1ECE3",
  colorScheme: "light",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body className="min-h-dvh bg-background font-sans text-ink antialiased">
        <AppProvider>
          <ToastProvider>{children}</ToastProvider>
        </AppProvider>
      </body>
    </html>
  );
}
