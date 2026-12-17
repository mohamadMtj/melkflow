"use client";

import { use } from "react";
import Link from "next/link";
import {
  ArrowUpLeft,
  Bath,
  BedDouble,
  Building2,
  Calendar,
  Car,
  Check,
  ExternalLink,
  Eye,
  Layers,
  MapPin,
  Pencil,
  Phone,
  Ruler,
  Sparkles,
  Target,
} from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeader } from "@/components/layout/page-header";
import { PropertyGallery } from "@/components/properties/property-gallery";
import { PropertyStatusSelect } from "@/components/properties/property-status-select";
import { SharePropertyButton } from "@/components/properties/share-property-button";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PropertyStatusBadge } from "@/components/ui/status-badge";
import { DEAL_TYPES, PROPERTY_TYPES } from "@/data/constants";
import {
  faNumber,
  formatArea,
  formatJalaliDateTime,
  formatPercent,
  formatPhone,
  getPropertyPriceLines,
} from "@/lib/format";
import { calculateMatch } from "@/lib/matching";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

export default function PropertyDetailsPage({ params }) {
  const { id } = use(params);
  const { properties, customers, team, proposeProperty } = useAppState();
  const { toast } = useToast();

  const property = properties.find((item) => item.id === id);

  if (!property) {
    return (
      <EmptyState
        icon={Building2}
        title="فایل ملکی پیدا نشد"
        description="ممکن است این فایل حذف شده باشد یا شناسه آن نادرست باشد."
        action={
          <Button href="/properties" variant="secondary">
            بازگشت به فهرست فایل‌ها
          </Button>
        }
      />
    );
  }

  const agent = team.find((member) => member.id === property.agentId);
  const priceLines = getPropertyPriceLines(property);

  const matchingCustomers = customers
    .filter((customer) => customer.status !== "closed")
    .map((customer) => ({
      customer,
      match: calculateMatch(property, customer),
    }))
    .sort((a, b) => b.match.score - a.match.score)
    .slice(0, 4);

  const specs = [
    { label: "متراژ بنا", value: formatArea(property.area), icon: Ruler },
    property.landArea
      ? { label: "متراژ زمین", value: formatArea(property.landArea), icon: Ruler }
      : null,
    property.bedrooms
      ? { label: "تعداد اتاق", value: `${faNumber(property.bedrooms)} خواب`, icon: BedDouble }
      : null,
    property.bathrooms
      ? { label: "سرویس بهداشتی", value: faNumber(property.bathrooms), icon: Bath }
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
    { label: "آسانسور", value: property.hasElevator ? "دارد" : "ندارد", icon: Building2 },
    { label: "انباری", value: property.hasStorage ? "دارد" : "ندارد", icon: Building2 },
  ].filter(Boolean);

  function handlePropose(customer) {
    const result = proposeProperty(customer.id, property.id);
    if (result.ok) {
      toast({
        title: "ملک به مشتری پیشنهاد شد",
        description: `پیشنهاد برای ${customer.name} در تاریخچه تعاملات ثبت شد.`,
        tone: "success",
      });
    } else if (result.reason === "already_proposed") {
      toast({
        title: "قبلاً پیشنهاد شده است",
        description: `این فایل پیش‌تر به ${customer.name} پیشنهاد شده بود.`,
        tone: "info",
      });
    }
  }

  return (
    <div className="space-y-7">
      <div className="space-y-3">
        <Breadcrumbs
          items={[
            { label: "داشبورد", href: "/dashboard" },
            { label: "فایل‌های ملکی", href: "/properties" },
            { label: property.title },
          ]}
        />

        <PageHeader
          title={property.title}
          meta={
            <>
              <PropertyStatusBadge status={property.status} />
              <Badge tone="navy">{DEAL_TYPES[property.dealType]}</Badge>
              <Badge tone="neutral">{PROPERTY_TYPES[property.propertyType]}</Badge>
              <span className="text-xs font-medium text-muted">کد فایل: {property.code}</span>
              <span className="inline-flex items-center gap-1 text-xs text-muted">
                <MapPin className="size-3.5" aria-hidden="true" />
                {property.city}، {property.district}
              </span>
            </>
          }
          actions={
            <>
              <SharePropertyButton
                property={property}
                variant="secondary"
                size="md"
                showLabel
                label="کپی لینک عمومی"
              />
              <Button href={`/p/${property.id}`} variant="secondary" icon={ExternalLink}>
                صفحه عمومی
              </Button>
              <Button href={`/properties/${property.id}/edit`} icon={Pencil}>
                ویرایش فایل
              </Button>
            </>
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          <PropertyGallery images={property.images} title={property.title} priority />

          <Card className="p-5 sm:p-6">
            <CardHeader className="pb-4">
              <div>
                <CardTitle>مشخصات فنی ملک</CardTitle>
                <CardDescription>اطلاعات ثبت‌شده و ویژگی‌های کلیدی این فایل</CardDescription>
              </div>
            </CardHeader>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {specs.map((spec) => {
                const Icon = spec.icon;
                return (
                  <div
                    key={spec.label}
                    className="rounded-2xl border border-line bg-ivory-25 p-3.5"
                  >
                    <dt className="flex items-center gap-1.5 text-xs text-muted">
                      <Icon className="size-3.5 text-navy-600" aria-hidden="true" />
                      {spec.label}
                    </dt>
                    <dd className="mt-1.5 text-sm font-bold text-ink">{spec.value}</dd>
                  </div>
                );
              })}
            </dl>
          </Card>

          {property.description || (property.amenities && property.amenities.length) ? (
            <Card className="space-y-5 p-5 sm:p-6">
              {property.description ? (
                <div>
                  <h2 className="text-base font-bold text-ink">توضیحات تکمیلی</h2>
                  <p className="mt-2.5 text-sm leading-8 text-ink-soft">
                    {property.description}
                  </p>
                </div>
              ) : null}

              {property.amenities?.length ? (
                <div>
                  <h3 className="text-sm font-bold text-ink">امکانات و ویژگی‌ها</h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {property.amenities.map((amenity) => (
                      <span
                        key={amenity}
                        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-ivory-50 px-3 py-1.5 text-xs font-medium text-ink-soft"
                      >
                        <Check className="size-3.5 text-success" aria-hidden="true" />
                        {amenity}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {property.address ? (
                <div className="rounded-2xl border border-line bg-ivory-25 p-4">
                  <p className="text-xs font-semibold text-muted">نشانی دقیق (داخلی)</p>
                  <p className="mt-1 text-sm font-medium text-ink">{property.address}</p>
                </div>
              ) : null}
            </Card>
          ) : null}
        </div>

        <aside className="min-w-0 space-y-6 lg:col-span-4">
          <Card className="p-5 sm:p-6">
            <p className="text-xs font-semibold text-muted">
              {property.dealType === "rent" ? "شرایط رهن و اجاره" : "قیمت پیشنهادی"}
            </p>
            <p className="mt-2 text-2xl font-extrabold text-ink">{priceLines.primary}</p>
            {priceLines.secondary ? (
              <p className="mt-1 text-sm font-medium text-muted">{priceLines.secondary}</p>
            ) : null}

            <div className="mt-5 border-t border-line pt-5">
              <PropertyStatusSelect property={property} />
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-xs">
              <div className="rounded-xl bg-ivory-50 p-3">
                <span className="flex items-center gap-1 text-muted">
                  <Eye className="size-3.5" aria-hidden="true" />
                  بازدید لینک
                </span>
                <span className="mt-1 block text-base font-bold text-ink">
                  {faNumber(property.views || 0)}
                </span>
              </div>
              <div className="rounded-xl bg-ivory-50 p-3">
                <span className="text-muted">تاریخ ثبت</span>
                <span className="mt-1 block font-semibold text-ink">
                  {formatJalaliDateTime(property.createdAt)}
                </span>
              </div>
            </div>
          </Card>

          {agent ? (
            <Card className="p-5">
              <p className="text-xs font-semibold text-muted">مشاور مسئول فایل</p>
              <div className="mt-3 flex items-center gap-3">
                <Avatar name={agent.name} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink">{agent.name}</p>
                  <p className="text-xs text-muted">{agent.title}</p>
                </div>
              </div>
              {agent.phone ? (
                <div className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-xs text-ink-soft">
                  <Phone className="size-3.5 text-muted" aria-hidden="true" />
                  <span dir="ltr">{formatPhone(agent.phone)}</span>
                </div>
              ) : null}
            </Card>
          ) : null}

          <Card className="p-5">
            <CardHeader className="pb-3">
              <div>
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <Target className="size-4 text-amber-600" aria-hidden="true" />
                  مشتریان هم‌خوان با این فایل
                </CardTitle>
                <CardDescription>محاسبه‌شده بر اساس بودجه، منطقه و متراژ</CardDescription>
              </div>
            </CardHeader>

            {matchingCustomers.length ? (
              <div className="space-y-3">
                {matchingCustomers.map(({ customer, match }) => (
                  <div
                    key={customer.id}
                    className="rounded-2xl border border-line bg-ivory-25 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/customers/${customer.id}`}
                        className="truncate text-sm font-bold text-ink hover:text-navy-700 hover:underline"
                      >
                        {customer.name}
                      </Link>
                      <Badge tone={match.qualityMeta.tone}>
                        {formatPercent(match.score)}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-muted">
                      {match.qualityMeta.label} · {faNumber(match.matchedCount)} از{" "}
                      {faNumber(match.criteriaCount)} معیار
                    </p>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={Sparkles}
                        onClick={() => handlePropose(customer)}
                      >
                        پیشنهاد ملک
                      </Button>
                      <Link
                        href={`/customers/${customer.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:underline"
                      >
                        پرونده
                        <ArrowUpLeft className="size-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted">مشتری فعالی برای تطبیق یافت نشد.</p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
