"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { copyText } from "@/lib/share";
import { useToast } from "@/providers/toast-provider";

export function SharePropertyButton({
  property,
  shareUrl = null,
  showAgentContact = true,
  onShareCreated,
  variant = "ghost",
  size = "icon",
  showLabel = false,
  className,
  label = "اشتراک‌گذاری ملک",
}) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  async function shareOrCopyUrl(url, title) {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title,
          text: `${title} | معرفی حرفه‌ای ملک در ملک‌فلو`,
          url,
        });
        toast({
          title: "صفحه ملک به اشتراک گذاشته شد",
          description: "لینک معرفی ملک آماده ارسال است.",
          tone: "success",
        });
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }

    const copied = await copyText(url);
    if (copied) {
      toast({
        title: "لینک اشتراک‌گذاری کپی شد",
        description: "می‌توانید این لینک امن را برای مشتری ارسال کنید.",
        tone: "success",
      });
    } else {
      toast({
        title: "کپی لینک ممکن نشد",
        description: url,
        tone: "info",
      });
    }
  }

  async function handleShare() {
    if (loading) return;

    // On public /p/[token] pages, share the current token URL directly without minting.
    if (shareUrl) {
      await shareOrCopyUrl(shareUrl, property?.title || "معرفی ملک");
      return;
    }

    if (!property?.id) return;
    setLoading(true);
    try {
      const result = await apiFetch(`/api/properties/${property.id}/shares`, {
        method: "POST",
        body: { showAgentContact },
      });

      if (!result.ok) {
        toast({
          title: "ساخت لینک اشتراک‌گذاری ممکن نشد",
          description: result.message,
          tone: "error",
        });
        return;
      }

      const fullUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${result.data.sharePath}`
          : result.data.sharePath;

      onShareCreated?.(result.data);
      await shareOrCopyUrl(fullUrl, property.title || "معرفی ملک");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      icon={Share2}
      onClick={handleShare}
      disabled={loading}
      aria-label={!showLabel ? label : undefined}
      title={label}
      className={className}
    >
      {showLabel ? (loading ? "در حال ساخت لینک..." : label) : null}
    </Button>
  );
}
