import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  Bath,
  BedDouble,
  Car,
  Images,
  MapPin,
  Maximize2,
} from "lucide-react";
import { PropertyStatusBadge } from "@/components/ui/status-badge";
import { DEAL_TYPES } from "@/data/constants";
import {
  formatArea,
  formatLocations,
  getPropertyPriceLines,
} from "@/lib/format";
import { SharePropertyButton } from "./share-property-button";

function PropertyMeta({ property, className }) {
  const items = [
    { icon: Maximize2, label: formatArea(property.area) },
    ...(property.bedrooms > 0
      ? [{ icon: BedDouble, label: `${formatArea(property.bedrooms, { unit: "خواب" })}` }]
      : []),
    ...(property.bathrooms > 0
      ? [{ icon: Bath, label: `${formatArea(property.bathrooms, { unit: "سرویس" })}` }]
      : []),
    ...(property.parking > 0
      ? [{ icon: Car, label: `${formatArea(property.parking, { unit: "پارکینگ" })}` }]
      : []),
  ];

  return (
    <ul className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-muted ${className || ""}`}>
      {items.map((item, index) => {
        const Icon = item.icon;
        return (
          <li key={`${item.label}-${index}`} className="inline-flex items-center gap-1.5">
            <Icon className="size-3.5 text-navy-400" aria-hidden="true" />
            <span>{item.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

function getPropertyImage(property) {
  return property.images?.[0] || "/images/property-2.jpg";
}

export function PropertyCard({ property }) {
  const price = getPropertyPriceLines(property, { compact: true });
  const imageCount = property.images?.length || 0;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-card border border-line bg-white shadow-card transition-[border-color,box-shadow] duration-200 hover:border-line-strong">
      <div className="relative aspect-[4/3] overflow-hidden bg-ivory-100">
        <Image
          src={getPropertyImage(property)}
          alt={property.title}
          fill
          sizes="(min-width: 1280px) 30vw, (min-width: 640px) 45vw, 100vw"
          className="object-cover"
        />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <PropertyStatusBadge status={property.status} />
          <span className="rounded-full border border-white/20 bg-navy-950/70 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-sm">
            {DEAL_TYPES[property.dealType]}
          </span>
        </div>
        <div className="absolute bottom-3 end-3 flex items-center gap-2">
          {imageCount > 1 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-navy-950/65 px-2 py-1.5 text-[10px] font-semibold text-white backdrop-blur-sm">
              <Images className="size-3.5" aria-hidden="true" />
              {imageCount.toLocaleString("fa-IR")}
            </span>
          ) : null}
          <SharePropertyButton property={property} variant="secondary" size="icon" />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-sm font-bold leading-6 text-ink">
          <Link
            href={`/properties/${property.id}`}
            className="rounded-md transition-colors hover:text-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2"
          >
            {property.title}
          </Link>
        </h3>
        <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
          <MapPin className="size-3.5 text-navy-400" aria-hidden="true" />
          <span>
            {property.district}
            {property.city ? `، ${property.city}` : ""}
          </span>
        </p>

        <PropertyMeta property={property} className="mt-3 border-t border-line/80 pt-3" />

        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div className="min-w-0">
            <p className="truncate text-[15px] font-extrabold tracking-[-0.01em] text-ink">
              {price.primary}
            </p>
            {price.secondary ? (
              <p className="mt-1 truncate text-[11px] text-muted">{price.secondary}</p>
            ) : null}
          </div>
          <Link
            href={`/properties/${property.id}`}
            aria-label={`مشاهده ${property.title}`}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700 transition-colors hover:bg-navy-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function PropertyListRow({ property }) {
  const price = getPropertyPriceLines(property, { compact: true });

  return (
    <article className="flex flex-col gap-4 rounded-card border border-line bg-white p-3 shadow-card transition-[border-color,box-shadow] duration-200 hover:border-line-strong sm:flex-row">
      <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl bg-ivory-100 sm:aspect-[4/3] sm:w-[210px]">
        <Image
          src={getPropertyImage(property)}
          alt={property.title}
          fill
          sizes="(min-width: 640px) 210px, 100vw"
          className="object-cover"
        />
        <div className="absolute start-3 top-3">
          <PropertyStatusBadge status={property.status} />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-1 sm:py-2 sm:pe-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold leading-6 text-ink">
              <Link
                href={`/properties/${property.id}`}
                className="rounded-md transition-colors hover:text-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2"
              >
                {property.title}
              </Link>
            </h3>
            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
              <MapPin className="size-3.5 text-navy-400" aria-hidden="true" />
              {formatLocations([property.district], { max: 1 })}
              {property.city ? `، ${property.city}` : ""}
            </p>
          </div>
          <span className="rounded-full border border-line bg-ivory-50 px-2.5 py-1 text-[10px] font-semibold text-ink-soft">
            {DEAL_TYPES[property.dealType]}
          </span>
        </div>

        <PropertyMeta property={property} className="mt-3" />

        <p className="mt-3 hidden text-xs leading-6 text-muted md:line-clamp-2">
          {property.description}
        </p>

        <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-4">
          <div className="min-w-0">
            <p className="truncate text-[15px] font-extrabold tracking-[-0.01em] text-ink">
              {price.primary}
            </p>
            {price.secondary ? (
              <p className="mt-1 truncate text-[11px] text-muted">{price.secondary}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5">
            <SharePropertyButton property={property} variant="ghost" size="iconSm" />
            <Link
              href={`/properties/${property.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-control bg-navy-50 px-3 text-[11px] font-semibold text-navy-700 transition-colors hover:bg-navy-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2"
            >
              مشاهده فایل
              <ArrowLeft className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
