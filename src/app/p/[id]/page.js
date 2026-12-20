"use client";

import { use, useCallback, useEffect, useState } from "react";
import {
  Bath,
  BedDouble,
  Building2,
  Calendar,
  Car,
  Check,
  Layers,
  MapPin,
  MessageCircle,
  Phone,
  Ruler,
  Send,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { PropertyGallery } from "@/components/properties/property-gallery";
import { SharePropertyButton } from "@/components/properties/share-property-button";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Textarea } from "@/components/ui/form";
import { PageLoading } from "@/components/ui/loading-state";
import { PropertyStatusBadge } from "@/components/ui/status-badge";
import { DEAL_TYPES, PROPERTY_TYPES } from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { faNumber, formatArea, formatPhone, getPropertyPriceLines } from "@/lib/format";
import { buildWhatsAppUrl } from "@/lib/share";
import { useToast } from "@/providers/toast-provider";

export default function PublicPropertyPage({ params }) {
  const { id: token } = use(params);
  const { toast } = useToast();

  const [shareData, setShareData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const [visitorName, setVisitorName] = useState("");
  const [visitorPhone, setVisitorPhone] = useState("");
  const [visitorNote, setVisitorNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const loadShare = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    const result = await apiFetch(`/api/public/shares/${encodeURIComponent(token)}`);
    if (!result.ok) {
      setShareData(null);
      setErrorMessage(result.message || "لینک معرفی ملک معتبر نیست یا منقضی شده است.");
    } else {
      setShareData(result.data);
    }
    setLoading(false);
  }, [token]);

  useEffect(() => {
    queueMicrotask(() => {
      loadShare();
    });
  }, [loadShare]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-background px-4 py-16">
        <div className="mx-auto max-w-4xl">
          <PageLoading label="در حال بارگذاری معرفی ملک..." />
        </div>
      </div>
    );
  }

  if (!shareData?.property) {
    return (
      <div className="min-h-dvh bg-background px-4 py-16">
        <div className="mx-auto max-w-xl">
          <EmptyState
            icon={Building2}
            title="صفحه ملک در دسترس نیست"
            description={errorMessage || "لینک معرفی ملک معتبر نیست یا این فایل از فهرست خارج شده است."}
            action={
              <Button href="/login" variant="secondary">
                ورود به ملک‌فلو
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const { property, workspace, agent } = shareData;
  const priceLines = getPropertyPriceLines(property);
  const currentUrl =
    typeof window !== "undefined" ? `${window.location.origin}/p/${token}` : `/p/${token}`;

  const specs = [
    { label: "متراژ", value: formatArea(property.area), icon: Ruler },
    property.bedrooms
      ? { label: "اتاق خواب", value: `${faNumber(property.bedrooms)} خواب`, icon: BedDouble }
      : null,
    property.bathrooms
      ? { label: "سرویس", value: faNumber(property.bathrooms), icon: Bath }
      : null,
    property.floor !== null && property.floor !== undefined
      ? {
          label: "طبقه",
          value: property.totalFloors
            ? `${faNumber(property.floor)} از ${faNumber(property.totalFloors)}`
            : faNumber(property.floor),
          icon: Layers,
        }
      : null,
    property.yearBuilt
      ? { label: "سال ساخت", value: faNumber(property.yearBuilt), icon: Calendar }
      : null,
    {
      label: "پارکینگ",
      value: property.parking > 0 ? `${faNumber(property.parking)} عدد` : "ندارد",
      icon: Car,
    },
  ].filter(Boolean);

  async function handleInquirySubmit(event) {
    event.preventDefault();
    if (submitting || !visitorName.trim() || !visitorPhone.trim()) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const result = await apiFetch(`/api/public/shares/${encodeURIComponent(token)}/inquiries`, {
        method: "POST",
        body: {
          name: visitorName.trim(),
          phone: visitorPhone.trim(),
          note: visitorNote.trim(),
        },
      });
      if (!result.ok) {
        setSubmitError(result.message);
        toast({
          title: "ثبت درخواست ممکن نشد",
          description: result.message,
          tone: "error",
        });
        return;
      }
      setSubmitted(true);
      toast({
        title: "درخواست بازدید ثبت شد",
        description: "مشاور مسئول به‌زودی با شما تماس می‌گیرد.",
        tone: "success",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const whatsappUrl = agent?.phone
    ? buildWhatsAppUrl(
        agent.phone,
        `سلام، درباره فایل «${property.title}» با کد ${property.code} در ملک‌فلو پیام می‌دهم.`,
      )
    : null;

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-line bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo href="/" subtitle={false} />
            {workspace?.name ? (
              <>
                <span className="hidden h-5 w-px bg-line sm:inline-block" aria-hidden="true" />
                <span className="hidden text-xs font-semibold text-muted sm:inline">
                  {workspace.name}
                </span>
              </>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-ivory-100 px-3 py-1 text-xs font-semibold text-ink-soft">
              کد {property.code}
            </span>
            <SharePropertyButton
              property={property}
              shareUrl={currentUrl}
              variant="secondary"
              size="sm"
              showLabel
              label="کپی لینک"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:py-10">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <PropertyStatusBadge status={property.status} />
            <Badge tone="navy">{DEAL_TYPES[property.dealType]}</Badge>
            <Badge tone="neutral">{PROPERTY_TYPES[property.propertyType]}</Badge>
          </div>
          <h1 className="text-2xl font-extrabold leading-snug text-ink sm:text-3xl">
            {property.title}
          </h1>
          {/* Approved privacy rule: show city and district ONLY; never expose exact street address. */}
          <p className="inline-flex items-center gap-1.5 text-sm text-muted">
            <MapPin className="size-4 text-amber-600" aria-hidden="true" />
            {property.city}، {property.district}
          </p>
        </div>

        <div className="grid gap-7 lg:grid-cols-12">
          <div className="min-w-0 space-y-6 lg:col-span-8">
            <PropertyGallery images={property.images} title={property.title} priority />

            <Card className="p-5 sm:p-6">
              <h2 className="text-base font-bold text-ink">مشخصات اصلی</h2>
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {specs.map((spec) => {
                  const Icon = spec.icon;
                  return (
                    <div
                      key={spec.label}
                      className="rounded-2xl border border-line bg-ivory-25 p-3.5"
                    >
                      <dt className="flex items-center gap-1.5 text-xs text-muted">
                        <Icon className="size-3.5 text-navy-700" aria-hidden="true" />
                        {spec.label}
                      </dt>
                      <dd className="mt-1.5 text-sm font-bold text-ink">{spec.value}</dd>
                    </div>
                  );
                })}
              </dl>
            </Card>

            {property.description ? (
              <Card className="p-5 sm:p-6">
                <h2 className="text-base font-bold text-ink">توضیحات ملک</h2>
                <p className="mt-3 text-sm leading-8 text-ink-soft">{property.description}</p>
              </Card>
            ) : null}

            {property.amenities?.length ? (
              <Card className="p-5 sm:p-6">
                <h2 className="text-base font-bold text-ink">امکانات</h2>
                <div className="mt-4 flex flex-wrap gap-2">
                  {property.amenities.map((amenity) => (
                    <span
                      key={amenity}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-ivory-50 px-3.5 py-1.5 text-xs font-medium text-ink-soft"
                    >
                      <Check className="size-3.5 text-success" aria-hidden="true" />
                      {amenity}
                    </span>
                  ))}
                </div>
              </Card>
            ) : null}
          </div>

          <aside className="min-w-0 space-y-6 lg:col-span-4">
            <div className="rounded-card border border-navy-700 bg-navy-800 p-6 text-white shadow-card">
              <p className="text-xs font-medium text-white/75">
                {property.dealType === "rent" ? "شرایط رهن و اجاره" : "قیمت پیشنهادی"}
              </p>
              <p className="mt-2 text-2xl font-extrabold text-amber-400">
                {priceLines.primary}
              </p>
              {priceLines.secondary ? (
                <p className="mt-1 text-sm text-white/85">{priceLines.secondary}</p>
              ) : null}
            </div>

            {agent ? (
              <Card className="p-5 sm:p-6">
                <p className="text-xs font-semibold text-muted">مشاور پاسخگو</p>
                <div className="mt-3 flex items-center gap-3">
                  <Avatar name={agent.name} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{agent.name}</p>
                    <p className="text-xs text-muted">
                      {agent.title}
                      {workspace?.name ? ` · ${workspace.name}` : ""}
                    </p>
                  </div>
                </div>
                {agent.phone || whatsappUrl ? (
                  <div className="mt-5 grid grid-cols-2 gap-2.5">
                    {agent.phone ? (
                      <Button href={`tel:${agent.phone}`} variant="primary" icon={Phone} size="sm">
                        تماس تلفنی
                      </Button>
                    ) : null}
                    {whatsappUrl ? (
                      <Button
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        variant="secondary"
                        icon={MessageCircle}
                        size="sm"
                      >
                        واتساپ
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                {agent.phone ? (
                  <p className="mt-3 text-center text-xs text-muted" dir="ltr">
                    {formatPhone(agent.phone)}
                  </p>
                ) : null}
              </Card>
            ) : null}

            <Card className="p-5 sm:p-6">
              <h2 className="text-base font-bold text-ink">درخواست هماهنگی بازدید</h2>
              <p className="mt-1 text-xs leading-6 text-muted">
                مشخصات خود را ثبت کنید تا مشاور با شما تماس بگیرد.
              </p>

              {submitted ? (
                <div className="mt-4 rounded-2xl border border-success-line bg-success-soft p-4 text-xs leading-6 text-success">
                  درخواست شما با موفقیت ثبت شد. مشاور {agent?.name || "مسئول"} به‌زودی با شما
                  تماس می‌گیرد.
                </div>
              ) : (
                <form onSubmit={handleInquirySubmit} className="mt-4 space-y-3.5">
                  {submitError ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-danger-line bg-danger-soft px-3 py-2 text-xs text-danger"
                    >
                      {submitError}
                    </div>
                  ) : null}
                  <Input
                    label="نام و نام خانوادگی"
                    required
                    value={visitorName}
                    onChange={(event) => setVisitorName(event.target.value)}
                    placeholder="مثلاً علی رضایی"
                  />
                  <Input
                    label="شماره تماس"
                    required
                    dir="ltr"
                    value={visitorPhone}
                    onChange={(event) => setVisitorPhone(event.target.value)}
                    placeholder="09123456789"
                  />
                  <Textarea
                    label="توضیحات یا زمان پیشنهادی"
                    optional
                    rows={3}
                    value={visitorNote}
                    onChange={(event) => setVisitorNote(event.target.value)}
                    placeholder="مثلاً امکان بازدید عصر پنجشنبه..."
                  />
                  <Button type="submit" className="w-full" icon={Send} disabled={submitting}>
                    {submitting ? "در حال ارسال..." : "ارسال درخواست بازدید"}
                  </Button>
                </form>
              )}
            </Card>
          </aside>
        </div>
      </main>
    </div>
  );
}
