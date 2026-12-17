import localFont from "next/font/local";

export const vazirmatn = localFont({
  src: "./fonts/Vazirmatn-Variable.woff2",
  variable: "--font-vazirmatn",
  display: "swap",
  weight: "100 900",
  style: "normal",
  fallback: ["Tahoma", "Segoe UI", "sans-serif"],
});
