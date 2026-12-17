"use client";

import { Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sharePropertyLink } from "@/lib/share";
import { useToast } from "@/providers/toast-provider";

export function SharePropertyButton({
  property,
  variant = "ghost",
  size = "icon",
  showLabel = false,
  className,
  label = "اشتراک‌گذاری ملک",
}) {
  const { toast } = useToast();

  async function handleShare() {
    const result = await sharePropertyLink(property);
    if (result.status === "copied") {
      toast({
        title: "لینک صفحه ملک کپی شد",
        description: "می‌توانید آن را برای مشتری ارسال کنید.",
        tone: "success",
      });
    } else if (result.status === "shared") {
      toast({
        title: "صفحه ملک به اشتراک گذاشته شد",
        description: "لینک معرفی ملک آماده ارسال است.",
        tone: "success",
      });
    } else if (result.status === "failed") {
      toast({
        title: "کپی لینک ممکن نشد",
        description: "لینک صفحه ملک را از نوار نشانی مرورگر کپی کنید.",
        tone: "error",
      });
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      icon={Share2}
      onClick={handleShare}
      aria-label={!showLabel ? label : undefined}
      title={label}
      className={className}
    >
      {showLabel ? label : null}
    </Button>
  );
}
