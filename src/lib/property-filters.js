import {
  DEAL_TYPES,
  PROPERTY_STATUS_META,
  PROPERTY_TYPES,
} from "@/data/constants";
import { formatToman, normalizeText } from "./format";

export const DEFAULT_PROPERTY_FILTERS = {
  q: "",
  dealType: "",
  propertyType: "",
  status: "",
  district: "",
  sort: "newest",
  minArea: "",
  maxArea: "",
  maxBudget: "",
  minBedrooms: 0,
};

export function getComparablePrice(property) {
  return property.dealType === "rent" ? Number(property.deposit) || 0 : Number(property.price) || 0;
}

export function filterAndSortProperties(properties, filters) {
  const query = normalizeText(filters.q);
  const minArea = Number(filters.minArea) || 0;
  const maxArea = Number(filters.maxArea) || 0;
  const maxBudget = Number(filters.maxBudget) || 0;
  const minBedrooms = Number(filters.minBedrooms) || 0;

  const filtered = properties.filter((property) => {
    if (filters.dealType && property.dealType !== filters.dealType) return false;
    if (filters.propertyType && property.propertyType !== filters.propertyType) return false;
    if (filters.status && property.status !== filters.status) return false;
    if (filters.district && property.district !== filters.district) return false;
    if (minArea && Number(property.area) < minArea) return false;
    if (maxArea && Number(property.area) > maxArea) return false;
    if (maxBudget && getComparablePrice(property) > maxBudget) return false;
    if (minBedrooms && Number(property.bedrooms) < minBedrooms) return false;

    if (!query) return true;
    const searchable = [
      property.title,
      property.code,
      property.district,
      property.city,
      property.address,
      property.description,
      DEAL_TYPES[property.dealType],
      PROPERTY_TYPES[property.propertyType],
      ...(property.amenities || []),
    ]
      .map(normalizeText)
      .join(" ");
    return searchable.includes(query);
  });

  const sorted = [...filtered];
  switch (filters.sort) {
    case "price-asc":
      sorted.sort((a, b) => getComparablePrice(a) - getComparablePrice(b));
      break;
    case "price-desc":
      sorted.sort((a, b) => getComparablePrice(b) - getComparablePrice(a));
      break;
    case "area-desc":
      sorted.sort((a, b) => Number(b.area) - Number(a.area));
      break;
    case "newest":
    default:
      sorted.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      break;
  }

  return sorted;
}

export function countAdvancedPropertyFilters(filters) {
  return [filters.minArea, filters.maxArea, filters.maxBudget, filters.minBedrooms].filter(
    (value) => Number(value) > 0,
  ).length;
}

export function getActivePropertyFilterChips(filters) {
  const chips = [];

  if (filters.dealType) {
    chips.push({
      key: "dealType",
      label: `معامله: ${DEAL_TYPES[filters.dealType] || filters.dealType}`,
    });
  }
  if (filters.propertyType) {
    chips.push({
      key: "propertyType",
      label: `نوع ملک: ${PROPERTY_TYPES[filters.propertyType] || filters.propertyType}`,
    });
  }
  if (filters.status) {
    chips.push({
      key: "status",
      label: `وضعیت: ${PROPERTY_STATUS_META[filters.status]?.label || filters.status}`,
    });
  }
  if (filters.district) {
    chips.push({ key: "district", label: `محله: ${filters.district}` });
  }
  if (Number(filters.minArea) > 0) {
    chips.push({
      key: "minArea",
      label: `از ${Number(filters.minArea).toLocaleString("fa-IR")} متر`,
    });
  }
  if (Number(filters.maxArea) > 0) {
    chips.push({
      key: "maxArea",
      label: `تا ${Number(filters.maxArea).toLocaleString("fa-IR")} متر`,
    });
  }
  if (Number(filters.maxBudget) > 0) {
    chips.push({
      key: "maxBudget",
      label: `بودجه تا ${formatToman(Number(filters.maxBudget), { compact: true })}`,
    });
  }
  if (Number(filters.minBedrooms) > 0) {
    chips.push({
      key: "minBedrooms",
      label: `حداقل ${Number(filters.minBedrooms).toLocaleString("fa-IR")} اتاق`,
    });
  }

  return chips;
}

export const EMPTY_FILTER_VALUE_BY_KEY = {
  dealType: "",
  propertyType: "",
  status: "",
  district: "",
  minArea: "",
  maxArea: "",
  maxBudget: "",
  minBedrooms: 0,
};
