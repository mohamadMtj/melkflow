"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Check,
  CircleAlert,
  Home,
  KeyRound,
  Map,
  Save,
  Store,
  Wallet,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Input, NumberInput, Select, Textarea } from "@/components/ui/form";
import {
  AMENITY_OPTIONS,
  DEAL_TYPES,
  IMAGE_LIBRARY,
  PROPERTY_STATUS_META,
  PROPERTY_STATUS_OPTIONS,
  PROPERTY_TYPES,
} from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { faNumber, formatToman } from "@/lib/format";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

const STEPS = [
  { id: 1, label: "اطلاعات ملک" },
  { id: 2, label: "قیمت و امکانات" },
  { id: 3, label: "تصاویر و انتشار" },
];

const DEAL_TYPE_CHOICES = [
  {
    value: "sale",
    label: "فروش",
    description: "قیمت فروش و انتقال مالکیت",
    icon: Wallet,
  },
  {
    value: "rent",
    label: "رهن و اجاره",
    description: "ودیعه و اجاره ماهانه",
    icon: KeyRound,
  },
];

const PROPERTY_TYPE_CHOICES = [
  { value: "apartment", label: "آپارتمان", icon: Building2 },
  { value: "villa", label: "ویلا", icon: Home },
  { value: "land", label: "زمین", icon: Map },
  { value: "office", label: "اداری", icon: Briefcase },
  { value: "shop", label: "مغازه", icon: Store },
];

const TYPE_IMAGE_SRCS = {
  apartment: [
    "/images/property-2.jpg",
    "/images/property-11.jpg",
    "/images/property-3.jpg",
    "/images/property-8.jpg",
    "/images/property-12.jpg",
    "/images/property-9.jpg",
  ],
  villa: [
    "/images/property-1.jpg",
    "/images/property-6.jpg",
    "/images/property-10.jpg",
    "/images/property-12.jpg",
    "/images/property-3.jpg",
    "/images/property-4.jpg",
  ],
  office: [
    "/images/type-office.jpg",
    "/images/property-3.jpg",
    "/images/property-11.jpg",
    "/images/property-8.jpg",
  ],
  shop: ["/images/type-shop.jpg", "/images/property-11.jpg", "/images/property-3.jpg"],
  land: ["/images/type-land.jpg", "/images/property-4.jpg", "/images/property-7.jpg"],
};

const AUTO_TITLE_NOUNS = {
  apartment: "آپارتمان",
  villa: "ویلا",
  land: "زمین",
  office: "دفتر اداری",
  shop: "مغازه",
};

const RESIDENTIAL_TYPES = ["apartment", "villa"];
const BUILDING_AMENITIES = AMENITY_OPTIONS.filter(
  (amenity) => amenity !== "آسانسور" && amenity !== "انباری",
);

function getTypeImages(propertyType) {
  const srcs = TYPE_IMAGE_SRCS[propertyType] || TYPE_IMAGE_SRCS.apartment;
  return srcs.map((src) => ({
    src,
    label: IMAGE_LIBRARY.find((item) => item.src === src)?.label || "تصویر ملک",
  }));
}

function buildAutoTitle(form) {
  if (form.title?.trim()) return form.title.trim();
  const parts = [AUTO_TITLE_NOUNS[form.propertyType] || "ملک"];
  if (form.area) parts.push(`${faNumber(form.area)} متری`);
  if (form.district) parts.push(`، ${form.district}`);
  return parts.join(" ");
}

function createFormState({ property, mode, defaultStatus, currentUserId }) {
  if (mode === "edit" && property) {
    return {
      dealType: property.dealType,
      propertyType: property.propertyType,
      status: property.status,
      title: property.title || "",
      district: property.district || "",
      address: property.address || "",
      area: property.area ?? "",
      landArea: property.landArea ?? "",
      bedrooms: property.bedrooms ?? 0,
      bathrooms: property.bathrooms ?? 0,
      yearBuilt: property.yearBuilt ?? "",
      floor: property.floor ?? "",
      totalFloors: property.totalFloors ?? "",
      parking: property.parking ?? 0,
      hasElevator: Boolean(property.hasElevator),
      hasStorage: Boolean(property.hasStorage),
      price: property.price ?? "",
      deposit: property.deposit ?? "",
      monthlyRent: property.monthlyRent ?? "",
      amenities: property.amenities || [],
      description: property.description || "",
      images: property.images?.length ? property.images : getTypeImages(property.propertyType).slice(0, 3).map((image) => image.src),
      agentId: property.agentId || currentUserId,
    };
  }

  const initialType = "apartment";
  return {
    dealType: "sale",
    propertyType: initialType,
    status: defaultStatus === "draft" ? "draft" : "active",
    title: "",
    district: "",
    address: "",
    area: "",
    landArea: "",
    bedrooms: 2,
    bathrooms: 1,
    yearBuilt: "",
    floor: "",
    totalFloors: "",
    parking: 1,
    hasElevator: true,
    hasStorage: true,
    price: "",
    deposit: "",
    monthlyRent: "",
    amenities: [],
    description: "",
    images: getTypeImages(initialType).slice(0, 3).map((image) => image.src),
    agentId: currentUserId,
  };
}

function validateStep(step, form) {
  const errors = {};

  if (step === 1) {
    if (!form.district) errors.district = "محله ملک را انتخاب کنید.";
    if (!form.area) errors.area = "متراژ ملک را وارد کنید.";
    else if (Number(form.area) < 10) errors.area = "متراژ واردشده باید حداقل ۱۰ متر باشد.";
    if (form.title && form.title.trim().length > 80) {
      errors.title = "عنوان نمی‌تواند بیشتر از ۸۰ نویسه باشد.";
    }
    if (
      form.yearBuilt !== "" &&
      (Number(form.yearBuilt) < 1300 || Number(form.yearBuilt) > 1420)
    ) {
      errors.yearBuilt = "سال ساخت را به شمسی و بین ۱۳۰۰ تا ۱۴۲۰ وارد کنید.";
    }
    if (
      form.floor !== "" &&
      (Number(form.floor) < -3 || Number(form.floor) > 100)
    ) {
      errors.floor = "شماره طبقه را در بازه ۳- تا ۱۰۰ وارد کنید.";
    }
    if (
      form.totalFloors !== "" &&
      (Number(form.totalFloors) < 1 || Number(form.totalFloors) > 100)
    ) {
      errors.totalFloors = "تعداد طبقات باید بین ۱ تا ۱۰۰ باشد.";
    }
  }

  if (step === 2) {
    if (form.dealType === "sale") {
      if (!form.price || Number(form.price) <= 0) {
        errors.price = "قیمت فروش را وارد کنید.";
      }
    } else {
      if (form.deposit === "") {
        errors.deposit = "مبلغ ودیعه را وارد کنید؛ در صورت نداشتن ودیعه، عدد ۰ را وارد کنید.";
      }
      if (!form.monthlyRent || Number(form.monthlyRent) <= 0) {
        errors.monthlyRent = "مبلغ اجاره ماهانه را وارد کنید.";
      }
    }
  }

  if (step === 3) {
    if (!form.images.length) errors.images = "حداقل یک تصویر برای صفحه ملک انتخاب کنید.";
    if (!form.agentId) errors.agentId = "مسئول فایل را انتخاب کنید.";
  }

  return errors;
}

function FormSection({ title, description, children, className }) {
  return (
    <section className={className}>
      <div className="mb-4">
        <h2 className="text-sm font-bold text-ink">{title}</h2>
        {description ? (
          <p className="mt-1 text-[11px] leading-6 text-muted">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function ChoiceButton({ selected, onClick, icon: Icon, label, description }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={
        selected
          ? "flex cursor-pointer items-center gap-3 rounded-control border border-navy-800 bg-navy-50 px-3.5 py-3 text-start shadow-soft transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2"
          : "flex cursor-pointer items-center gap-3 rounded-control border border-line bg-white px-3.5 py-3 text-start transition-colors hover:border-navy-300 hover:bg-ivory-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2"
      }
    >
      <span
        className={
          selected
            ? "inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-navy-800 text-white"
            : "inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-ivory-100 text-navy-600"
        }
        aria-hidden="true"
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-bold text-ink">{label}</span>
        {description ? (
          <span className="mt-1 block text-[10px] leading-4 text-muted">{description}</span>
        ) : null}
      </span>
    </button>
  );
}

function ProgressSteps({ currentStep }) {
  return (
    <ol className="flex items-start" aria-label="مراحل ثبت ملک">
      {STEPS.map((step, index) => {
        const completed = currentStep > step.id;
        const active = currentStep === step.id;
        return (
          <li key={step.id} className="flex min-w-0 flex-1 items-start">
            <div className="flex min-w-0 flex-col items-center gap-2 text-center">
              <span
                className={
                  completed
                    ? "inline-flex size-8 items-center justify-center rounded-full bg-navy-800 text-white"
                    : active
                      ? "inline-flex size-8 items-center justify-center rounded-full bg-accent text-xs font-extrabold text-navy-900 shadow-soft"
                      : "inline-flex size-8 items-center justify-center rounded-full border border-line-strong bg-white text-xs font-bold text-muted"
                }
                aria-hidden="true"
              >
                {completed ? <Check className="size-4" strokeWidth={2.6} /> : faNumber(step.id)}
              </span>
              <span
                className={
                  active
                    ? "text-[11px] font-bold text-ink"
                    : "text-[11px] font-medium text-muted"
                }
              >
                {step.label}
              </span>
              <span className="sr-only">
                {completed ? "تکمیل‌شده" : active ? "مرحله فعلی" : "در انتظار"}
              </span>
            </div>
            {index < STEPS.length - 1 ? (
              <span
                className={
                  completed
                    ? "mt-4 h-px min-w-3 flex-1 bg-navy-300"
                    : "mt-4 h-px min-w-3 flex-1 bg-line"
                }
                aria-hidden="true"
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function SummaryPanel({ form }) {
  const title = buildAutoTitle(form);
  const previewImage =
    form.images?.[0] ||
    TYPE_IMAGE_SRCS[form.propertyType]?.[0] ||
    "/images/property-2.jpg";
  const priceLabel =
    form.dealType === "rent"
      ? form.deposit !== ""
        ? `ودیعه ${formatToman(form.deposit, { compact: true })}`
        : "ودیعه ثبت نشده"
      : form.price
        ? formatToman(form.price, { compact: true })
        : "قیمت ثبت نشده";

  return (
    <Card className="overflow-hidden">
      <div className="relative aspect-[16/10] bg-ivory-100">
        <Image
          src={previewImage}
          alt=""
          fill
          sizes="(min-width: 1280px) 310px, 100vw"
          className="object-cover"
        />
        <div className="absolute start-3 top-3 flex items-center gap-2">
          <Badge tone="navy">{PROPERTY_TYPES[form.propertyType]}</Badge>
          <Badge tone="accent">{DEAL_TYPES[form.dealType]}</Badge>
        </div>
      </div>
      <div className="p-4">
        <p className="text-xs font-bold leading-6 text-ink">{title || "عنوان فایل"}</p>
        <p className="mt-1 text-[11px] text-muted">
          {[form.district, form.area ? `${faNumber(form.area)} متر` : null]
            .filter(Boolean)
            .join(" · ") || "محله و متراژ را وارد کنید"}
        </p>
        <div className="mt-4 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-3 text-[11px]">
            <span className="text-muted">وضعیت</span>
            <span className="font-semibold text-ink">
              {PROPERTY_STATUS_META[form.status]?.label || "—"}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-[11px]">
            <span className="text-muted">قیمت</span>
            <span className="font-semibold text-ink">{priceLabel}</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-[11px]">
            <span className="text-muted">تصاویر</span>
            <span className="font-semibold text-ink">{faNumber(form.images.length)} تصویر</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function PropertyWizard({ mode = "create", property = null }) {
  const router = useRouter();
  const { toast } = useToast();
  const { currentUser, preferences, getScope } = useAppState();
  const currentUserId = currentUser?.id || "";
  const canAssignOthers = getScope("properties")?.manageScope === "workspace";

  const [assignees, setAssignees] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState(() =>
    createFormState({
      property,
      mode,
      defaultStatus: preferences.defaultPropertyStatus,
      currentUserId,
    }),
  );
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState({});
  const errorSummaryRef = useRef(null);
  const formTopRef = useRef(null);

  const effectiveAgentId = form.agentId || currentUserId;

  useEffect(() => {
    if (!canAssignOthers) return;
    let active = true;
    apiFetch("/api/team/assignees").then((res) => {
      if (!active) return;
      if (res.ok && Array.isArray(res.data?.assignees)) {
        setAssignees(res.data.assignees);
      }
    });
    return () => {
      active = false;
    };
  }, [canAssignOthers]);

  const selectedImages = form.images || [];
  const typeImages = getTypeImages(form.propertyType);
  const isResidential = RESIDENTIAL_TYPES.includes(form.propertyType);
  const activeAgents =
    canAssignOthers && assignees.length
      ? assignees
      : currentUser
        ? [{ id: currentUser.id, name: currentUser.name }]
        : [];
  const statusOptions =
    mode === "edit"
      ? PROPERTY_STATUS_OPTIONS
      : PROPERTY_STATUS_OPTIONS.filter((option) =>
          ["active", "draft"].includes(option.value),
        );

  function clearErrors() {
    setErrors((previous) => (Object.keys(previous).length ? {} : previous));
  }

  function setField(name, value) {
    setForm((previous) => ({ ...previous, [name]: value }));
    clearErrors();
  }

  function handleDealType(value) {
    setForm((previous) => ({
      ...previous,
      dealType: value,
      price: value === "sale" ? previous.price : "",
      deposit: value === "rent" ? previous.deposit : "",
      monthlyRent: value === "rent" ? previous.monthlyRent : "",
    }));
    clearErrors();
  }

  function handlePropertyType(value) {
    setForm((previous) => {
      const next = { ...previous, propertyType: value };
      if (value === "land") {
        next.bedrooms = 0;
        next.bathrooms = 0;
        next.parking = 0;
        next.hasElevator = false;
        next.hasStorage = false;
        next.yearBuilt = "";
        next.floor = "";
        next.totalFloors = "";
      } else if (value === "office" || value === "shop") {
        next.bedrooms = 0;
        next.bathrooms = previous.bathrooms || 1;
        next.parking = previous.parking || 1;
      } else {
        next.bedrooms = previous.bedrooms || 2;
        next.bathrooms = previous.bathrooms || 1;
        next.parking = previous.parking || 1;
      }
      next.images = getTypeImages(value)
        .slice(0, Math.min(3, getTypeImages(value).length))
        .map((image) => image.src);
      return next;
    });
    clearErrors();
  }

  function toggleAmenity(amenity, checked) {
    setForm((previous) => ({
      ...previous,
      amenities: checked
        ? [...previous.amenities, amenity]
        : previous.amenities.filter((item) => item !== amenity),
    }));
  }

  function toggleImage(src) {
    setForm((previous) => {
      const selected = previous.images.includes(src);
      if (selected) {
        return { ...previous, images: previous.images.filter((image) => image !== src) };
      }
      if (previous.images.length >= 6) return previous;
      return { ...previous, images: [...previous.images, src] };
    });
    clearErrors();
  }

  function focusOnErrors() {
    window.requestAnimationFrame(() => {
      errorSummaryRef.current?.focus();
    });
  }

  function scrollToForm() {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    formTopRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
  }

  function showErrors(nextErrors) {
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) focusOnErrors();
  }

  async function handleStepSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    if (step < 3) {
      const nextErrors = validateStep(step, form);
      if (Object.keys(nextErrors).length) {
        showErrors(nextErrors);
        return;
      }
      setErrors({});
      setStep((previous) => previous + 1);
      scrollToForm();
      return;
    }

    const finalForm = { ...form, agentId: effectiveAgentId };
    const finalErrors = {
      ...validateStep(1, finalForm),
      ...validateStep(2, finalForm),
      ...validateStep(3, finalForm),
    };
    if (Object.keys(finalErrors).length) {
      showErrors(finalErrors);
      return;
    }

    const town = form.district === "لواسان" ? "لواسان" : "تهران";
    const payload = {
      title: buildAutoTitle(form),
      description: form.description.trim(),
      dealType: form.dealType,
      propertyType: form.propertyType,
      status: form.status,
      city: town,
      district: form.district,
      address: form.address.trim(),
      area: Number(form.area),
      landArea: form.landArea === "" ? null : Number(form.landArea),
      bedrooms: isResidential ? Number(form.bedrooms) || 0 : 0,
      bathrooms: form.propertyType === "land" ? 0 : Number(form.bathrooms) || 0,
      yearBuilt: form.yearBuilt === "" || form.propertyType === "land" ? null : Number(form.yearBuilt),
      floor: form.floor === "" || form.propertyType === "land" ? null : Number(form.floor),
      totalFloors:
        form.totalFloors === "" || form.propertyType === "land"
          ? null
          : Number(form.totalFloors),
      parking: form.propertyType === "land" ? 0 : Number(form.parking) || 0,
      hasElevator: form.propertyType === "land" ? false : Boolean(form.hasElevator),
      hasStorage: form.propertyType === "land" ? false : Boolean(form.hasStorage),
      price: form.dealType === "sale" ? Number(form.price) || 0 : null,
      deposit: form.dealType === "rent" ? Number(form.deposit) || 0 : null,
      monthlyRent: form.dealType === "rent" ? Number(form.monthlyRent) || 0 : null,
      amenities: form.amenities,
      images: form.images,
      ...(canAssignOthers && effectiveAgentId ? { agentId: effectiveAgentId } : {}),
    };

    setSubmitting(true);
    try {
      if (mode === "edit" && property) {
        const result = await apiFetch(`/api/properties/${property.id}`, {
          method: "PATCH",
          body: payload,
        });
        if (!result.ok) {
          toast({
            title: "ذخیره تغییرات ممکن نشد",
            description: result.message,
            tone: "error",
          });
          showErrors({ submit: result.message });
          return;
        }
        toast({
          title: "تغییرات فایل ذخیره شد",
          description: `${payload.title} با موفقیت به‌روزرسانی شد.`,
          tone: "success",
        });
        router.push(`/properties/${result.data.property.id}`);
        router.refresh();
        return;
      }

      const result = await apiFetch("/api/properties", {
        method: "POST",
        body: payload,
      });
      if (!result.ok) {
        toast({
          title: "ثبت ملک ممکن نشد",
          description: result.message,
          tone: "error",
        });
        showErrors({ submit: result.message });
        return;
      }
      toast({
        title: form.status === "draft" ? "پیش‌نویس ملک ذخیره شد" : "ملک با موفقیت ثبت شد",
        description:
          form.status === "draft"
            ? "می‌توانید بعداً اطلاعات را تکمیل و فایل را منتشر کنید."
            : "صفحه جزئیات ملک و لینک معرفی امن آن آماده است.",
        tone: "success",
      });
      router.push(`/properties/${result.data.property.id}`);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  function handlePrevious() {
    if (step === 1) return;
    setErrors({});
    setStep((previous) => previous - 1);
    scrollToForm();
  }

  const hasErrors = Object.keys(errors).length > 0;
  const submitLabel =
    mode === "edit"
      ? "ذخیره تغییرات"
      : form.status === "draft"
        ? "ذخیره پیش‌نویس"
        : "ثبت و انتشار";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="فایل ملکی"
        title={mode === "edit" ? "ویرایش فایل ملکی" : "ثبت ملک جدید"}
        description={
          mode === "edit"
            ? "اطلاعات فایل را به‌روزرسانی کنید. تغییرات پس از ذخیره در فهرست و داشبورد اعمال می‌شود."
            : "فقط چند اطلاعات ضروری را وارد کنید؛ بقیه موارد را می‌توانید بعداً تکمیل کنید. عنوان فایل به‌صورت خودکار ساخته می‌شود."
        }
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_310px]">
        <Card
          ref={formTopRef}
          className="scroll-mt-24 overflow-hidden"
        >
          <div className="border-b border-line bg-ivory-25 px-4 py-5 sm:px-6">
            <ProgressSteps currentStep={step} />
          </div>

          <form onSubmit={handleStepSubmit} noValidate>
            <div className="space-y-6 p-4 sm:p-6">
              {hasErrors ? (
                <div
                  ref={errorSummaryRef}
                  tabIndex={-1}
                  role="alert"
                  aria-labelledby="property-wizard-errors-title"
                  className="rounded-control border border-danger-line bg-danger-soft px-4 py-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-danger focus-visible:ring-offset-2"
                >
                  <div className="flex items-start gap-2.5">
                    <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                    <div>
                      <h2 id="property-wizard-errors-title" className="text-xs font-bold text-danger">
                        لطفاً موارد زیر را بررسی کنید
                      </h2>
                      <ul className="mt-2 space-y-1 text-[11px] leading-5 text-danger">
                        {Object.values(errors).map((message) => (
                          <li key={message}>• {message}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ) : null}

              {step === 1 ? (
                <>
                  <FormSection
                    title="این فایل برای فروش است یا رهن و اجاره؟"
                    description="نوع معامله را انتخاب کنید؛ فیلدهای قیمت بر همین اساس نمایش داده می‌شوند."
                  >
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {DEAL_TYPE_CHOICES.map((choice) => (
                        <ChoiceButton
                          key={choice.value}
                          selected={form.dealType === choice.value}
                          onClick={() => handleDealType(choice.value)}
                          icon={choice.icon}
                          label={choice.label}
                          description={choice.description}
                        />
                      ))}
                    </div>
                  </FormSection>

                  <FormSection title="نوع ملک">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {PROPERTY_TYPE_CHOICES.map((choice) => {
                        const selected = form.propertyType === choice.value;
                        const Icon = choice.icon;
                        return (
                          <button
                            key={choice.value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => handlePropertyType(choice.value)}
                            className={
                              selected
                                ? "flex cursor-pointer flex-col items-center gap-2 rounded-control border border-navy-800 bg-navy-50 px-2 py-3 text-[11px] font-bold text-navy-800 shadow-soft transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2"
                                : "flex cursor-pointer flex-col items-center gap-2 rounded-control border border-line bg-white px-2 py-3 text-[11px] font-medium text-ink-soft transition-colors hover:border-navy-300 hover:bg-ivory-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2"
                            }
                          >
                            <Icon className="size-4" aria-hidden="true" />
                            {choice.label}
                          </button>
                        );
                      })}
                    </div>
                  </FormSection>

                  <FormSection title="موقعیت و متراژ">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Select
                        label="محله"
                        required
                        placeholder="انتخاب محله"
                        value={form.district}
                        onChange={(event) => setField("district", event.target.value)}
                        error={errors.district}
                        options={[
                          "سعادت‌آباد",
                          "زعفرانیه",
                          "ونک",
                          "جردن",
                          "نیاوران",
                          "پونک",
                          "یوسف‌آباد",
                          "شهرک غرب",
                          "اکباتان",
                          "تهرانپارس",
                          "پاسداران",
                          "الهیه",
                          "لواسان",
                          "آرژانتین",
                        ].map((district) => ({ value: district, label: district }))}
                      />
                      <NumberInput
                        label="متراژ (متر مربع)"
                        required
                        value={form.area}
                        onChange={(value) => setField("area", value)}
                        error={errors.area}
                        placeholder="مثلاً ۱۲۰"
                      />
                      {["villa", "land"].includes(form.propertyType) ? (
                        <NumberInput
                          label="متراژ زمین (متر مربع)"
                          optional
                          value={form.landArea}
                          onChange={(value) => setField("landArea", value)}
                          placeholder="مثلاً ۴۵۰"
                        />
                      ) : null}
                      <Input
                        label="عنوان فایل"
                        optional
                        value={form.title}
                        onChange={(event) => setField("title", event.target.value)}
                        error={errors.title}
                        placeholder={buildAutoTitle(form) || "به‌صورت خودکار ساخته می‌شود"}
                        hint="اگر خالی بگذارید، عنوان از نوع ملک، متراژ و محله ساخته می‌شود."
                        wrapperClassName={["villa", "land"].includes(form.propertyType) ? "sm:col-span-2" : ""}
                      />
                      <Input
                        label="آدرس"
                        optional
                        value={form.address}
                        onChange={(event) => setField("address", event.target.value)}
                        placeholder="خیابان، کوچه و پلاک"
                        wrapperClassName="sm:col-span-2"
                      />
                    </div>
                  </FormSection>

                  <FormSection title="مشخصات اصلی">
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                      {isResidential ? (
                        <>
                          <Select
                            label="تعداد اتاق"
                            value={String(form.bedrooms)}
                            onChange={(event) =>
                              setField("bedrooms", Number(event.target.value))
                            }
                            options={[1, 2, 3, 4, 5, 6].map((count) => ({
                              value: String(count),
                              label: faNumber(count),
                            }))}
                          />
                          <Select
                            label="تعداد سرویس"
                            value={String(form.bathrooms)}
                            onChange={(event) =>
                              setField("bathrooms", Number(event.target.value))
                            }
                            options={[1, 2, 3, 4].map((count) => ({
                              value: String(count),
                              label: faNumber(count),
                            }))}
                          />
                        </>
                      ) : null}
                      {form.propertyType !== "land" ? (
                        <Select
                          label="پارکینگ"
                          value={String(form.parking)}
                          onChange={(event) =>
                            setField("parking", Number(event.target.value))
                          }
                          options={[0, 1, 2, 3, 4].map((count) => ({
                            value: String(count),
                            label: count === 0 ? "ندارد" : faNumber(count),
                          }))}
                        />
                      ) : null}
                      {form.propertyType !== "land" ? (
                        <NumberInput
                          label="سال ساخت (شمسی)"
                          optional
                          grouped={false}
                          value={form.yearBuilt}
                          onChange={(value) => setField("yearBuilt", value)}
                          error={errors.yearBuilt}
                          placeholder="مثلاً ۱۴۰۱"
                        />
                      ) : null}
                      {form.propertyType !== "land" ? (
                        <>
                          <NumberInput
                            label="طبقه"
                            optional
                            grouped={false}
                            value={form.floor}
                            onChange={(value) => setField("floor", value)}
                            error={errors.floor}
                            placeholder="مثلاً ۴"
                          />
                          <NumberInput
                            label="تعداد طبقات ساختمان"
                            optional
                            grouped={false}
                            value={form.totalFloors}
                            onChange={(value) => setField("totalFloors", value)}
                            error={errors.totalFloors}
                            placeholder="مثلاً ۶"
                          />
                        </>
                      ) : null}
                    </div>

                    {form.propertyType !== "land" ? (
                      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-control border border-line bg-ivory-25 px-3.5 py-3">
                        <Checkbox
                          label="آسانسور"
                          checked={form.hasElevator}
                          onChange={(checked) => setField("hasElevator", checked)}
                        />
                        <Checkbox
                          label="انباری"
                          checked={form.hasStorage}
                          onChange={(checked) => setField("hasStorage", checked)}
                        />
                      </div>
                    ) : null}
                  </FormSection>
                </>
              ) : null}

              {step === 2 ? (
                <>
                  <FormSection
                    title={form.dealType === "rent" ? "ودیعه و اجاره ماهانه" : "قیمت فروش"}
                    description={
                      form.dealType === "rent"
                        ? "مبالغ را به تومان وارد کنید. در صورت نداشتن ودیعه، عدد ۰ را ثبت کنید."
                        : "قیمت را به تومان و به‌صورت کامل وارد کنید."
                    }
                  >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {form.dealType === "sale" ? (
                        <NumberInput
                          label="قیمت فروش (تومان)"
                          required
                          value={form.price}
                          onChange={(value) => setField("price", value)}
                          error={errors.price}
                          placeholder="مثلاً ۱۲٬۵۰۰٬۰۰۰٬۰۰۰"
                          wrapperClassName="sm:col-span-2"
                        />
                      ) : (
                        <>
                          <NumberInput
                            label="ودیعه (تومان)"
                            required
                            value={form.deposit}
                            onChange={(value) => setField("deposit", value)}
                            error={errors.deposit}
                            placeholder="مثلاً ۶۰۰٬۰۰۰٬۰۰۰"
                          />
                          <NumberInput
                            label="اجاره ماهانه (تومان)"
                            required
                            value={form.monthlyRent}
                            onChange={(value) => setField("monthlyRent", value)}
                            error={errors.monthlyRent}
                            placeholder="مثلاً ۴۲٬۰۰۰٬۰۰۰"
                          />
                        </>
                      )}
                    </div>
                  </FormSection>

                  <FormSection
                    title="امکانات ملک"
                    description="مواردی را که در ملک وجود دارد انتخاب کنید؛ این موارد در صفحه معرفی و تطبیق هوشمند استفاده می‌شوند."
                  >
                    <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                      {BUILDING_AMENITIES.map((amenity) => (
                        <Checkbox
                          key={amenity}
                          label={amenity}
                          checked={form.amenities.includes(amenity)}
                          onChange={(checked) => toggleAmenity(amenity, checked)}
                        />
                      ))}
                    </div>
                  </FormSection>

                  <FormSection
                    title="توضیحات"
                    description="چند جمله درباره نورگیری، دسترسی، شرایط پرداخت یا ویژگی‌های خاص ملک بنویسید."
                  >
                    <Textarea
                      label="توضیحات ملک"
                      optional
                      rows={5}
                      value={form.description}
                      onChange={(event) => setField("description", event.target.value)}
                      placeholder="مثلاً: واحد نورگیر در طبقه میانی، نزدیک به مترو و مراکز خرید..."
                    />
                  </FormSection>
                </>
              ) : null}

              {step === 3 ? (
                <>
                  <FormSection
                    title="تصاویر ملک"
                    description="در این نسخه از تصاویر نمونه استفاده می‌شود. بارگذاری فایل در فاز بک‌اند فعال خواهد شد."
                  >
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {typeImages.map((image) => {
                        const selected = selectedImages.includes(image.src);
                        return (
                          <button
                            key={image.src}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleImage(image.src)}
                            className={
                              selected
                                ? "group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-control border-2 border-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2"
                                : "group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-control border-2 border-transparent ring-1 ring-line transition-[box-shadow] hover:ring-navy-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2"
                            }
                          >
                            <Image
                              src={image.src}
                              alt={image.label}
                              fill
                              sizes="(min-width: 640px) 240px, 50vw"
                              className="object-cover"
                            />
                            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy-950/80 to-transparent px-2 pb-2 pt-6 text-start text-[10px] font-medium text-white">
                              {image.label}
                            </span>
                            {selected ? (
                              <span className="absolute start-2 top-2 inline-flex size-6 items-center justify-center rounded-full bg-white text-navy-800 shadow-soft">
                                <Check className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                    {errors.images ? (
                      <p role="alert" className="mt-2 text-[11px] text-danger">
                        {errors.images}
                      </p>
                    ) : null}
                    <p className="mt-2 text-[11px] text-muted">
                      {faNumber(selectedImages.length)} تصویر انتخاب شده است؛ حداکثر ۶ تصویر.
                    </p>
                  </FormSection>

                  <FormSection
                    title="وضعیت و مسئول فایل"
                    description="مشخص کنید فایل همین حالا منتشر شود یا به‌عنوان پیش‌نویس بماند."
                  >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Select
                        label="وضعیت انتشار"
                        value={form.status}
                        onChange={(event) => setField("status", event.target.value)}
                        options={statusOptions.map((option) => ({
                          value: option.value,
                          label: option.label,
                        }))}
                        hint="فایل‌های پیش‌نویس در صفحه عمومی و فهرست فایل‌های فعال نمایش داده نمی‌شوند."
                      />
                      <Select
                        label="مسئول فایل"
                        required
                        disabled={!canAssignOthers}
                        value={effectiveAgentId}
                        onChange={(event) => setField("agentId", event.target.value)}
                        error={errors.agentId}
                        options={activeAgents.map((member) => ({
                          value: member.id,
                          label: member.name,
                        }))}
                      />
                    </div>
                  </FormSection>

                  <div className="rounded-control border border-line bg-ivory-25 px-4 py-3.5">
                    <p className="text-xs font-semibold text-ink">آماده انتشار؟</p>
                    <p className="mt-1 text-[11px] leading-6 text-muted">
                      پس از ثبت، می‌توانید از صفحه جزئیات، لینک معرفی ملک را کپی و برای مشتری
                      ارسال کنید. صفحه عمومی فقط اطلاعات معرفی ملک را نمایش می‌دهد.
                    </p>
                  </div>
                </>
              ) : null}
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-line bg-ivory-25 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <Link
                href={mode === "edit" && property ? `/properties/${property.id}` : "/properties"}
                className="inline-flex h-10 items-center justify-center rounded-control px-3 text-xs font-medium text-muted transition-colors hover:bg-white hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800"
              >
                انصراف
              </Link>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                {step > 1 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    icon={ArrowRight}
                    onClick={handlePrevious}
                  >
                    مرحله قبل
                  </Button>
                ) : null}
                <Button
                  type="submit"
                  size="md"
                  disabled={submitting}
                  icon={step === 3 ? Save : null}
                  iconEnd={step < 3 ? ArrowLeft : null}
                >
                  {step < 3 ? "مرحله بعد" : submitting ? "در حال ذخیره..." : submitLabel}
                </Button>
              </div>
            </div>
          </form>
        </Card>

        <aside className="space-y-4 xl:sticky xl:top-24">
          <SummaryPanel form={form} />
          <Card className="p-4">
            <p className="text-xs font-bold text-ink">ثبت سریع‌تر</p>
            <ul className="mt-3 space-y-2.5 text-[11px] leading-6 text-muted">
              <li className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                فقط محله، متراژ، قیمت و یک تصویر الزامی‌اند؛ بقیه موارد اختیاری‌اند.
              </li>
              <li className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                عنوان فایل به‌صورت خودکار از نوع ملک، متراژ و محله ساخته می‌شود.
              </li>
              <li className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                پیش‌نویس‌ها در فهرست فایل‌ها باقی می‌مانند و می‌توانید بعداً منتشرشان کنید.
              </li>
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
}
