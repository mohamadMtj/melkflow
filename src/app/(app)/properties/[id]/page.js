"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  ArrowUpLeft,
  Bath,
  BedDouble,
  Building2,
  Calendar,
  Car,
  Check,
  Eye,
  Handshake,
  Layers,
  Link2,
  Lock,
  MapPin,
  MapPinCheck,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Ruler,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeader } from "@/components/layout/page-header";
import { PropertyGallery } from "@/components/properties/property-gallery";
import { PropertyOwnersCard } from "@/components/properties/property-owners-card";
import { PropertyStatusSelect } from "@/components/properties/property-status-select";
import { SharePropertyButton } from "@/components/properties/share-property-button";
import { RecordTransactionModal } from "@/components/transactions/record-transaction-modal";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoading } from "@/components/ui/loading-state";
import {
  PropertyStatusBadge,
  TransactionPartyRoleBadge,
  TransactionStatusBadge,
  VisitDecisionBadge,
  VisitStatusBadge,
} from "@/components/ui/status-badge";
import { RecordVisitModal } from "@/components/visits/record-visit-modal";
import { DEAL_TYPES, PROPERTY_TYPES } from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import {
  faNumber,
  formatArea,
  formatJalaliDateTime,
  formatPercent,
  formatPhone,
  formatToman,
  getPropertyPriceLines,
} from "@/lib/format";
import { calculateMatch } from "@/lib/matching";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

export default function PropertyDetailsPage({ params }) {
  const { id } = use(params);
  const { hasPerm, getScope } = useAppState();
  const { toast } = useToast();

  const canEdit = hasPerm("properties.edit");
  const canShare = hasPerm("sharing.create");
  const canRevokeShare = hasPerm("sharing.revoke");
  const canViewCustomers = hasPerm("customers.view");
  const canPropose = hasPerm("customers.interactions.create");
  const canViewVisits = hasPerm("visits.view");
  const canCreateVisit = hasPerm("visits.create");
  const canViewTransactions = hasPerm("transactions.view");
  const canCreateTransaction = hasPerm("transactions.create");
  const canManageShares =
    canRevokeShare && getScope("properties")?.manageScope !== undefined;

  const [property, setProperty] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [shares, setShares] = useState([]);
  const [visits, setVisits] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(null);
  const [archiving, setArchiving] = useState(false);
  const [revokingShareId, setRevokingShareId] = useState(null);
  const [proposingCustomerId, setProposingCustomerId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorState(null);

    const propRes = await apiFetch(`/api/properties/${id}`);
    if (!propRes.ok) {
      setErrorState({ status: propRes.status, message: propRes.message });
      setProperty(null);
      setLoading(false);
      return;
    }

    setProperty(propRes.data.property);

    const [sharesRes, customersRes, visitsRes, txRes] = await Promise.all([
      apiFetch(`/api/properties/${id}/shares`),
      canViewCustomers ? apiFetch("/api/customers?pageSize=50") : Promise.resolve(null),
      canViewVisits ? apiFetch(`/api/visits?propertyId=${id}&pageSize=20`) : Promise.resolve(null),
      canViewTransactions
        ? apiFetch(`/api/transactions?propertyId=${id}&pageSize=20`)
        : Promise.resolve(null),
    ]);

    if (sharesRes?.ok) {
      setShares(sharesRes.data.shares || []);
    }
    if (customersRes?.ok) {
      setCustomers(customersRes.data.items || []);
    }
    if (visitsRes?.ok) {
      setVisits(visitsRes.data.items || []);
    }
    if (txRes?.ok) {
      setTransactions(txRes.data.items || []);
    }

    setLoading(false);
  }, [canViewCustomers, canViewTransactions, canViewVisits, id]);

  useEffect(() => {
    queueMicrotask(() => {
      loadData();
    });
  }, [loadData]);

  const matchingCustomers = useMemo(() => {
    if (!property || !customers.length) return [];
    return customers
      .filter((customer) => customer.status !== "closed" && customer.requirements)
      .map((customer) => ({
        customer,
        match: calculateMatch(property, customer),
      }))
      .sort((a, b) => b.match.score - a.match.score)
      .slice(0, 4);
  }, [customers, property]);

  async function handleArchive() {
    if (!property || archiving || property.status === "archived") return;
    setArchiving(true);
    try {
      const res = await apiFetch(`/api/properties/${property.id}/archive`, { method: "POST" });
      if (!res.ok) {
        toast({ title: "بایگانی فایل ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      setProperty(res.data.property);
      toast({
        title: "فایل بایگانی شد",
        description: "اطلاعات تاریخی فایل حفظ شده و لینک‌های عمومی آن غیرفعال شدند.",
        tone: "success",
      });
    } finally {
      setArchiving(false);
    }
  }

  async function handleRevokeShare(shareId) {
    if (!property || revokingShareId) return;
    setRevokingShareId(shareId);
    try {
      const res = await apiFetch(`/api/properties/${property.id}/shares/${shareId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast({ title: "لغو لینک ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      setShares((prev) =>
        prev.map((item) =>
          item.id === shareId
            ? { ...item, isActive: false, revokedAt: res.data.revokedAt || new Date().toISOString() }
            : item,
        ),
      );
      toast({ title: "لینک اشتراک‌گذاری لغو شد", tone: "success" });
    } finally {
      setRevokingShareId(null);
    }
  }

  async function handlePropose(customer) {
    if (!property || proposingCustomerId) return;
    setProposingCustomerId(customer.id);
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/interactions`, {
        method: "POST",
        body: {
          type: "proposal",
          title: "پیشنهاد ملک به مشتری",
          note: `${property.title} به‌عنوان گزینه مناسب به مشتری پیشنهاد شد.`,
          propertyId: property.id,
        },
      });
      if (res.ok) {
        toast({
          title: "ملک به مشتری پیشنهاد شد",
          description: `پیشنهاد برای ${customer.name} در تاریخچه تعاملات ثبت شد.`,
          tone: "success",
        });
      } else if (res.code === "ALREADY_PROPOSED") {
        toast({
          title: "قبلاً پیشنهاد شده است",
          description: `این فایل پیش‌تر به ${customer.name} پیشنهاد شده بود.`,
          tone: "info",
        });
      } else {
        toast({ title: "ثبت پیشنهاد ممکن نشد", description: res.message, tone: "error" });
      }
    } finally {
      setProposingCustomerId(null);
    }
  }

  if (loading) {
    return <PageLoading label="در حال دریافت جزئیات فایل..." />;
  }

  if (errorState?.status === 403) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="دسترسی به این فایل مجاز نیست"
        description={errorState.message}
        action={
          <Button href="/properties" variant="secondary">
            بازگشت به فهرست فایل‌ها
          </Button>
        }
      />
    );
  }

  if (errorState && errorState.status !== 404) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="دریافت فایل ممکن نشد"
        description={errorState.message}
        action={
          <Button variant="secondary" icon={RefreshCw} onClick={loadData}>
            تلاش مجدد
          </Button>
        }
      />
    );
  }

  if (!property) {
    return (
      <EmptyState
        icon={Building2}
        title="فایل ملکی پیدا نشد"
        description="ممکن است این فایل وجود نداشته باشد یا در محدوده دسترسی شما نباشد."
        action={
          <Button href="/properties" variant="secondary">
            بازگشت به فهرست فایل‌ها
          </Button>
        }
      />
    );
  }

  const agent = property.agent;
  const priceLines = getPropertyPriceLines(property);
  const canCreateShare =
    canShare && property.status !== "draft" && property.status !== "archived";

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
              {canCreateShare ? (
                <SharePropertyButton
                  property={property}
                  variant="secondary"
                  size="md"
                  showLabel
                  label="ساخت لینک اشتراک‌گذاری"
                  onShareCreated={loadData}
                />
              ) : null}
              {canEdit && property.status !== "archived" ? (
                <Button
                  variant="secondary"
                  icon={Archive}
                  disabled={archiving}
                  onClick={handleArchive}
                >
                  {archiving ? "در حال بایگانی..." : "بایگانی"}
                </Button>
              ) : null}
              {canEdit ? (
                <Button href={`/properties/${property.id}/edit`} icon={Pencil}>
                  ویرایش فایل
                </Button>
              ) : null}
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

          {property.description || (property.amenities && property.amenities.length) || property.address ? (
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
                  <p className="text-xs font-semibold text-muted">نشانی دقیق (فقط داخلی)</p>
                  <p className="mt-1 text-sm font-medium text-ink">{property.address}</p>
                </div>
              ) : null}
            </Card>
          ) : null}

          <PropertyOwnersCard propertyId={property.id} />

          {canViewVisits ? (
            <Card className="p-5 sm:p-6 space-y-4">
              <CardHeader className="pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <MapPinCheck className="size-4 text-navy-700" aria-hidden="true" />
                      بازدیدهای ثبت‌شده این ملک
                    </CardTitle>
                    <CardDescription>
                      بازخورد بازدیدکنندگان با حفظ محرمانگی یادداشت‌های داخلی
                    </CardDescription>
                  </div>
                  {canCreateVisit ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={Plus}
                      onClick={() => setVisitModalOpen(true)}
                    >
                      ثبت بازدید
                    </Button>
                  ) : null}
                </div>
              </CardHeader>

              {visits.length ? (
                <div className="space-y-3">
                  {visits.map((v) => {
                    const item = (v.items || []).find((i) => i.propertyId === property.id);
                    const hasPrivate = item && Object.prototype.hasOwnProperty.call(item, "privateNotes");
                    return (
                      <div key={v.id} className="rounded-2xl border border-line bg-ivory-25 p-3.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <VisitStatusBadge status={v.status} />
                            {item ? <VisitDecisionBadge decision={item.decision} /> : null}
                            {v.customer ? (
                              <Link
                                href={`/customers/${v.customer.id}`}
                                className="text-xs font-bold text-ink hover:text-navy-700 hover:underline"
                              >
                                {v.customer.name}
                              </Link>
                            ) : null}
                          </div>
                          <span className="text-[11px] text-muted">
                            {formatJalaliDateTime(v.visitedAt)}
                          </span>
                        </div>
                        {item?.feedback ? (
                          <p className="text-xs text-ink-soft">{item.feedback}</p>
                        ) : null}
                        {hasPrivate && item.privateNotes ? (
                          <p className="rounded-lg border border-amber-300 bg-amber-50/75 px-2.5 py-1.5 text-[11px] text-amber-950">
                            <Lock className="me-1 inline size-3 text-amber-700" aria-hidden="true" />
                            {item.privateNotes}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-muted">هنوز بازدیدی برای این ملک ثبت نشده است.</p>
              )}
            </Card>
          ) : null}

          {canViewTransactions ? (
            <Card className="p-5 sm:p-6 space-y-4">
              <CardHeader className="pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <Handshake className="size-4 text-navy-700" aria-hidden="true" />
                      معاملات این ملک
                    </CardTitle>
                    <CardDescription>
                      سابقه معاملات در جریان، نهایی‌شده و برگشت‌خورده
                    </CardDescription>
                  </div>
                  {canCreateTransaction ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={Plus}
                      onClick={() => setTxModalOpen(true)}
                    >
                      ثبت معامله
                    </Button>
                  ) : null}
                </div>
              </CardHeader>

              {transactions.length ? (
                <div className="space-y-3">
                  {transactions.map((tx) => {
                    const hasCommission = Object.prototype.hasOwnProperty.call(tx, "commissionAmount");
                    return (
                      <div key={tx.id} className="rounded-2xl border border-line bg-ivory-25 p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <TransactionStatusBadge
                              status={tx.status}
                              reversed={Boolean(tx.reversedAt)}
                            />
                            <Badge tone="navy">{DEAL_TYPES[tx.dealType]}</Badge>
                          </div>
                          <span className="text-[11px] text-muted">
                            {formatJalaliDateTime(tx.transactionDate)}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-ink">
                          {tx.dealType === "sale"
                            ? formatToman(tx.finalPrice, { compact: false })
                            : `ودیعه ${formatToman(tx.finalDeposit, { compact: true })} / اجاره ${formatToman(tx.finalMonthlyRent, { compact: true })}`}
                          {hasCommission && tx.commissionAmount != null ? (
                            <span className="ms-2 font-medium text-amber-800">
                              (کمیسیون: {formatToman(tx.commissionAmount, { compact: true })})
                            </span>
                          ) : null}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {(tx.parties || []).map((party) => (
                            <span
                              key={party.id}
                              className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-0.5 text-[11px]"
                            >
                              <TransactionPartyRoleBadge role={party.role} />
                              <Link
                                href={`/customers/${party.customerId}`}
                                className="font-semibold text-ink hover:text-navy-700 hover:underline"
                              >
                                {party.customer?.name || "شخص"}
                              </Link>
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-muted">هنوز معامله‌ای برای این ملک ثبت نشده است.</p>
              )}
            </Card>
          ) : null}

          <Card className="p-5 sm:p-6">
            <CardHeader className="pb-3">
              <div>
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <Link2 className="size-4 text-navy-700" aria-hidden="true" />
                  لینک‌های اشتراک‌گذاری عمومی
                </CardTitle>
                <CardDescription>
                  هر لینک با توکن امن یکتا ساخته می‌شود و نشانی دقیق ملک در آن نمایش داده نمی‌شود.
                </CardDescription>
              </div>
            </CardHeader>
            {shares.length ? (
              <div className="space-y-2.5">
                {shares.map((share) => {
                  const expired = share.expiresAt && new Date(share.expiresAt) <= new Date();
                  const active = share.isActive && !share.revokedAt && !expired;
                  return (
                    <div
                      key={share.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-ivory-25 px-4 py-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={active ? "success" : "neutral"}>
                          {share.revokedAt ? "لغوشده" : expired ? "منقضی‌شده" : "فعال"}
                        </Badge>
                        <span className="text-muted">
                          ساخته‌شده در {formatJalaliDateTime(share.createdAt)}
                        </span>
                        <span className="text-muted">· {faNumber(share.viewsCount)} بازدید</span>
                      </div>
                      {active && canManageShares ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Trash2}
                          disabled={revokingShareId === share.id}
                          onClick={() => handleRevokeShare(share.id)}
                        >
                          {revokingShareId === share.id ? "در حال لغو..." : "لغو لینک"}
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-muted">
                هنوز لینک اشتراک‌گذاری عمومی برای این ملک ساخته نشده است.
              </p>
            )}
          </Card>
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
              <PropertyStatusSelect
                property={property}
                disabled={!canEdit}
                onUpdated={(updated) => setProperty(updated)}
              />
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-xs">
              <div className="rounded-xl bg-ivory-50 p-3">
                <span className="flex items-center gap-1 text-muted">
                  <Eye className="size-3.5" aria-hidden="true" />
                  بازدید لینک
                </span>
                <span className="mt-1 block text-base font-bold text-ink">
                  {faNumber(property.viewsCount || 0)}
                </span>
              </div>
              <div className="rounded-xl bg-ivory-50 p-3">
                <span className="text-muted">درخواست بازدید</span>
                <span className="mt-1 block text-base font-bold text-ink">
                  {faNumber(property.inquiriesCount || 0)}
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
                  <p className="text-xs text-muted">{agent.title || "مشاور"}</p>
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

          {canViewCustomers ? (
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
                        {canPropose ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={Sparkles}
                            disabled={proposingCustomerId === customer.id}
                            onClick={() => handlePropose(customer)}
                          >
                            {proposingCustomerId === customer.id ? "در حال ثبت..." : "پیشنهاد ملک"}
                          </Button>
                        ) : (
                          <span />
                        )}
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
          ) : null}
        </aside>
      </div>

      <RecordVisitModal
        open={visitModalOpen}
        onClose={() => setVisitModalOpen(false)}
        initialPropertyId={property.id}
        onSaved={loadData}
      />

      <RecordTransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        initialPropertyId={property.id}
        onSaved={loadData}
      />
    </div>
  );
}
