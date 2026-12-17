"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpLeft,
  CheckCircle2,
  MapPin,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { SharePropertyButton } from "@/components/properties/share-property-button";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Checkbox } from "@/components/ui/form";
import { CustomerPriorityBadge, PropertyStatusBadge } from "@/components/ui/status-badge";
import { DEAL_TYPES, PROPERTY_TYPES } from "@/data/constants";
import {
  faNumber,
  formatLocations,
  formatPercent,
  getPropertyPriceLines,
  getRequirementBudgetLabel,
} from "@/lib/format";
import { getTopPropertyMatches } from "@/lib/matching";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

export default function MatchingPage() {
  const { customers, properties, proposeProperty } = useAppState();
  const { toast } = useToast();

  const activeCustomers = useMemo(
    () => customers.filter((customer) => customer.status !== "closed"),
    [customers],
  );

  const [selectedCustomerId, setSelectedCustomerId] = useState(
    () => activeCustomers[0]?.id || customers[0]?.id || "",
  );
  const [activeOnly, setActiveOnly] = useState(true);

  const selectedCustomer =
    customers.find((item) => item.id === selectedCustomerId) || activeCustomers[0] || null;

  const rankedMatches = useMemo(() => {
    if (!selectedCustomer) return [];
    return getTopPropertyMatches(properties, selectedCustomer, {
      activeOnly,
      limit: 12,
    });
  }, [activeOnly, properties, selectedCustomer]);

  function handlePropose(property) {
    if (!selectedCustomer) return;
    const result = proposeProperty(selectedCustomer.id, property.id);
    if (result.ok) {
      toast({
        title: "فایل به مشتری پیشنهاد شد",
        description: `«${property.title}» در تاریخچه ${selectedCustomer.name} ثبت شد.`,
        tone: "success",
      });
    } else if (result.reason === "already_proposed") {
      toast({
        title: "قبلاً پیشنهاد شده است",
        description: `این فایل پیش‌تر به ${selectedCustomer.name} پیشنهاد شده بود.`,
        tone: "info",
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="موتور تطبیق هوشمند"
        title="تطبیق فایل و مشتری"
        description="مقایسه خودکار نیازهای هر مشتری با فایل‌های موجود بر اساس بودجه، منطقه، متراژ، اتاق و امکانات."
        actions={
          <Checkbox
            label="فقط فایل‌های فعال"
            checked={activeOnly}
            onChange={setActiveOnly}
          />
        }
      />

      {!customers.length ? (
        <EmptyState
          icon={Target}
          title="مشتری‌ای برای تطبیق وجود ندارد"
          description="ابتدا یک مشتری با نیازهای مشخص ثبت کنید."
          action={
            <Button href="/customers" variant="secondary">
              رفتن به مشتریان
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <aside className="min-w-0 space-y-3 lg:col-span-4">
            <Card className="p-4">
              <CardHeader className="pb-3">
                <div>
                  <CardTitle className="text-sm">انتخاب مشتری</CardTitle>
                  <CardDescription>یک متقاضی را برای مشاهده فایل‌های هم‌خوان انتخاب کنید</CardDescription>
                </div>
              </CardHeader>

              <div className="space-y-2">
                {activeCustomers.map((customer) => {
                  const selected = customer.id === selectedCustomer?.id;
                  return (
                    <button
                      key={customer.id}
                      type="button"
                      onClick={() => setSelectedCustomerId(customer.id)}
                      className={`flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-2xl border p-3 text-start transition-colors ${
                        selected
                          ? "border-navy-800 bg-navy-50/70"
                          : "border-line bg-white hover:bg-ivory-25"
                      }`}
                    >
                      <Avatar name={customer.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-bold text-ink">
                            {customer.name}
                          </span>
                          <CustomerPriorityBadge priority={customer.priority} />
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-muted">
                          {DEAL_TYPES[customer.requirements?.dealType]} ·{" "}
                          {PROPERTY_TYPES[customer.requirements?.propertyType]} ·{" "}
                          {getRequirementBudgetLabel(customer.requirements)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>

            {selectedCustomer ? (
              <Card className="p-4 sm:p-5">
                <p className="text-xs font-semibold text-muted">خلاصه نیازهای مشتری</p>
                <p className="mt-1 text-base font-bold text-ink">{selectedCustomer.name}</p>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">بودجه:</dt>
                    <dd className="font-semibold text-ink">
                      {getRequirementBudgetLabel(selectedCustomer.requirements)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">مناطق:</dt>
                    <dd className="font-medium text-ink-soft">
                      {formatLocations(selectedCustomer.requirements?.locations)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">حداقل متراژ:</dt>
                    <dd className="font-medium text-ink-soft">
                      {selectedCustomer.requirements?.minArea
                        ? `${faNumber(selectedCustomer.requirements.minArea)} متر`
                        : "نامشخص"}
                    </dd>
                  </div>
                </dl>
                <div className="mt-4 border-t border-line pt-3">
                  <Link
                    href={`/customers/${selectedCustomer.id}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-navy-800 hover:underline"
                  >
                    مشاهده پرونده کامل مشتری
                    <ArrowUpLeft className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </Card>
            ) : null}
          </aside>

          <div className="min-w-0 space-y-4 lg:col-span-8">
            {rankedMatches.length ? (
              rankedMatches.map(({ property, match }) => {
                const priceLines = getPropertyPriceLines(property, { compact: true });
                const alreadyProposed = (selectedCustomer?.interactions || []).some(
                  (interaction) =>
                    interaction.type === "proposal" && interaction.propertyId === property.id,
                );

                return (
                  <Card key={property.id} className="overflow-hidden p-4 sm:p-5">
                    <div className="flex flex-col gap-4 sm:flex-row">
                      <Link
                        href={`/properties/${property.id}`}
                        className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-2xl bg-ivory-100 sm:w-48"
                      >
                        <Image
                          src={property.images?.[0] || "/images/property-2.jpg"}
                          alt={property.title}
                          fill
                          sizes="(min-width: 640px) 192px, 100vw"
                          className="object-cover"
                        />
                      </Link>

                      <div className="min-w-0 flex-1 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone={match.qualityMeta.tone}>
                                {formatPercent(match.score)} · {match.qualityMeta.label}
                              </Badge>
                              <PropertyStatusBadge status={property.status} />
                              <span className="text-[11px] text-muted">{property.code}</span>
                            </div>
                            <Link
                              href={`/properties/${property.id}`}
                              className="mt-1.5 block truncate text-base font-bold text-ink hover:text-navy-700 hover:underline"
                            >
                              {property.title}
                            </Link>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="size-3.5" aria-hidden="true" />
                                {property.district}
                              </span>
                              <span>·</span>
                              <span>{faNumber(property.area)} متر</span>
                              <span>·</span>
                              <span className="font-bold text-ink">{priceLines.primary}</span>
                            </p>
                          </div>
                        </div>

                        <div className="grid gap-1.5 sm:grid-cols-2">
                          {match.criteria.map((criterion) => (
                            <div
                              key={criterion.key}
                              className="flex items-start gap-1.5 rounded-xl bg-ivory-25 px-2.5 py-1.5 text-[11px]"
                            >
                              {criterion.met ? (
                                <CheckCircle2
                                  className="mt-0.5 size-3.5 shrink-0 text-success"
                                  aria-hidden="true"
                                />
                              ) : (
                                <XCircle
                                  className="mt-0.5 size-3.5 shrink-0 text-muted"
                                  aria-hidden="true"
                                />
                              )}
                              <div className="min-w-0">
                                <span className="font-semibold text-ink-soft">
                                  {criterion.label}:{" "}
                                </span>
                                <span className="text-muted">{criterion.detail}</span>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="sm"
                              variant={alreadyProposed ? "subtle" : "primary"}
                              icon={Sparkles}
                              onClick={() => handlePropose(property)}
                            >
                              {alreadyProposed ? "پیشنهاد شده" : "پیشنهاد به مشتری"}
                            </Button>
                            <SharePropertyButton
                              property={property}
                              variant="secondary"
                              size="sm"
                              showLabel
                              label="کپی لینک"
                            />
                          </div>
                          <Button
                            href={`/properties/${property.id}`}
                            size="sm"
                            variant="ghost"
                            iconEnd={ArrowUpLeft}
                          >
                            جزئیات ملک
                          </Button>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })
            ) : (
              <EmptyState
                icon={Target}
                title="فایلی برای نمایش یافت نشد"
                description="فیلتر «فقط فایل‌های فعال» را بردارید یا فایل جدیدی ثبت کنید."
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
