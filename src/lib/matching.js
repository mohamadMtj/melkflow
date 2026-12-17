import { PROPERTY_TYPES } from "@/data/constants";
import { faNumber, formatToman } from "./format";

export const MATCH_WEIGHTS = {
  dealType: 10,
  propertyType: 10,
  budget: 25,
  location: 20,
  area: 10,
  bedrooms: 10,
  amenities: 15,
};

export const MATCH_QUALITY_META = {
  excellent: { label: "تطابق عالی", tone: "success" },
  good: { label: "تطابق خوب", tone: "info" },
  fair: { label: "تطابق متوسط", tone: "neutral" },
  weak: { label: "تطابق کم", tone: "neutral" },
};

export function getMatchQuality(score) {
  if (score >= 85) return "excellent";
  if (score >= 70) return "good";
  if (score >= 50) return "fair";
  return "weak";
}

function propertyHasFeature(property, feature) {
  const normalizedFeature = String(feature || "").trim();
  if (normalizedFeature === "پارکینگ") return Number(property.parking) > 0;
  if (normalizedFeature === "آسانسور") return Boolean(property.hasElevator);
  if (normalizedFeature === "انباری" || normalizedFeature === "انبار") {
    return Boolean(property.hasStorage);
  }
  return (property.amenities || []).some((amenity) =>
    amenity.includes(normalizedFeature.replace("انباری", "انبار")),
  );
}

function budgetCriterion(property, requirements) {
  const full = MATCH_WEIGHTS.budget;

  if (requirements.dealType === "rent") {
    if (!requirements.depositMax && !requirements.monthlyRentMax) {
      return {
        key: "budget",
        label: "بودجه",
        weight: full,
        earned: full,
        met: true,
        detail: "سقف بودجه تعیین نشده است",
      };
    }

    if (property.dealType !== "rent") {
      return {
        key: "budget",
        label: "بودجه",
        weight: full,
        earned: 0,
        met: false,
        detail: "قیمت این فایل با نوع معامله مشتری هم‌خوانی ندارد",
      };
    }

    const depositOk =
      !requirements.depositMax || Number(property.deposit) <= requirements.depositMax;
    const rentOk =
      !requirements.monthlyRentMax || Number(property.monthlyRent) <= requirements.monthlyRentMax;

    if (depositOk && rentOk) {
      return {
        key: "budget",
        label: "بودجه",
        weight: full,
        earned: full,
        met: true,
        detail: "ودیعه و اجاره ماهانه در محدوده بودجه است",
      };
    }

    if (depositOk || rentOk) {
      return {
        key: "budget",
        label: "بودجه",
        weight: full,
        earned: 12,
        met: false,
        detail: depositOk
          ? "ودیعه مناسب است اما اجاره ماهانه بالاتر از بودجه است"
          : "اجاره ماهانه مناسب است اما ودیعه بالاتر از بودجه است",
      };
    }

    return {
      key: "budget",
      label: "بودجه",
      weight: full,
      earned: 0,
      met: false,
      detail: "ودیعه و اجاره ماهانه هر دو بالاتر از بودجه هستند",
    };
  }

  if (!requirements.budgetMax) {
    return {
      key: "budget",
      label: "بودجه",
      weight: full,
      earned: full,
      met: true,
      detail: "سقف بودجه تعیین نشده است",
    };
  }

  if (property.dealType !== "sale" || !Number(property.price)) {
    return {
      key: "budget",
      label: "بودجه",
      weight: full,
      earned: 0,
      met: false,
      detail: "قیمت فروش این فایل با نیاز مشتری هم‌خوانی ندارد",
    };
  }

  const price = Number(property.price);
  if (price <= requirements.budgetMax) {
    return {
      key: "budget",
      label: "بودجه",
      weight: full,
      earned: full,
      met: true,
      detail: "قیمت در محدوده بودجه مشتری است",
    };
  }

  const overPercent = ((price - requirements.budgetMax) / requirements.budgetMax) * 100;
  let earned = 0;
  if (overPercent <= 5) earned = 18;
  else if (overPercent <= 10) earned = 12;
  else if (overPercent <= 20) earned = 6;

  return {
    key: "budget",
    label: "بودجه",
    weight: full,
    earned,
    met: false,
    detail:
      earned > 0
        ? `${faNumber(Math.round(overPercent))}٪ بالاتر از بودجه؛ قابل مذاکره`
        : `${formatToman(price - requirements.budgetMax, { compact: true })} بالاتر از بودجه`,
  };
}

export function calculateMatch(property, customer) {
  const requirements = customer?.requirements || {};
  const criteria = [];

  const dealTypeMet = requirements.dealType === property.dealType;
  criteria.push({
    key: "dealType",
    label: "نوع معامله",
    weight: MATCH_WEIGHTS.dealType,
    earned: dealTypeMet ? MATCH_WEIGHTS.dealType : 0,
    met: dealTypeMet,
    detail: dealTypeMet
      ? "نوع معامله با درخواست مشتری یکسان است"
      : "نوع معامله با درخواست مشتری تفاوت دارد",
  });

  const propertyTypeMet = requirements.propertyType === property.propertyType;
  criteria.push({
    key: "propertyType",
    label: "نوع ملک",
    weight: MATCH_WEIGHTS.propertyType,
    earned: propertyTypeMet ? MATCH_WEIGHTS.propertyType : 0,
    met: propertyTypeMet,
    detail: propertyTypeMet
      ? `${PROPERTY_TYPES[property.propertyType] || "ملک"} مطابق نیاز مشتری است`
      : `مشتری ${PROPERTY_TYPES[requirements.propertyType] || "نوع دیگری"} می‌خواهد`,
  });

  criteria.push(budgetCriterion(property, requirements));

  const locations = requirements.locations || [];
  const locationMet =
    locations.length === 0 || locations.includes(property.district);
  criteria.push({
    key: "location",
    label: "موقعیت",
    weight: MATCH_WEIGHTS.location,
    earned: locationMet ? MATCH_WEIGHTS.location : 0,
    met: locationMet,
    detail:
      locations.length === 0
        ? "محدودیت مکانی تعیین نشده است"
        : locationMet
          ? `${property.district} در مناطق مورد نظر مشتری است`
          : `${property.district} در فهرست مناطق مورد نظر نیست`,
  });

  const minimumArea = Number(requirements.minArea) || 0;
  let areaEarned = MATCH_WEIGHTS.area;
  let areaMet = true;
  let areaDetail = "متراژ بیشتر از حداقل نیاز مشتری است";

  if (!minimumArea) {
    areaDetail = "حداقل متراژ تعیین نشده است";
  } else if (Number(property.area) < minimumArea) {
    const shortfall = ((minimumArea - Number(property.area)) / minimumArea) * 100;
    areaMet = false;
    if (shortfall <= 10) {
      areaEarned = 5;
      areaDetail = `${faNumber(Math.round(shortfall))}٪ کمتر از متراژ مورد نیاز`;
    } else {
      areaEarned = 0;
      areaDetail = `${faNumber(Math.round(shortfall))}٪ کمتر از متراژ مورد نیاز`;
    }
  }
  criteria.push({
    key: "area",
    label: "متراژ",
    weight: MATCH_WEIGHTS.area,
    earned: areaEarned,
    met: areaMet,
    detail: areaDetail,
  });

  const minimumBedrooms = Number(requirements.minBedrooms) || 0;
  let bedroomsEarned = MATCH_WEIGHTS.bedrooms;
  let bedroomsMet = true;
  let bedroomsDetail = "تعداد اتاق با نیاز مشتری هم‌خوانی دارد";

  if (!minimumBedrooms) {
    bedroomsDetail = "حداقل تعداد اتاق تعیین نشده است";
  } else if (Number(property.bedrooms) < minimumBedrooms) {
    bedroomsMet = false;
    bedroomsEarned = minimumBedrooms - Number(property.bedrooms) === 1 ? 4 : 0;
    bedroomsDetail = `${faNumber(
      minimumBedrooms - Number(property.bedrooms),
    )} اتاق کمتر از نیاز مشتری`;
  }
  criteria.push({
    key: "bedrooms",
    label: "تعداد اتاق",
    weight: MATCH_WEIGHTS.bedrooms,
    earned: bedroomsEarned,
    met: bedroomsMet,
    detail: bedroomsDetail,
  });

  const mustHave = requirements.mustHave || [];
  const matchedFeatures = mustHave.filter((feature) =>
    propertyHasFeature(property, feature),
  );
  const amenitiesMet = matchedFeatures.length === mustHave.length;
  const amenitiesEarned =
    mustHave.length === 0
      ? MATCH_WEIGHTS.amenities
      : Math.round((MATCH_WEIGHTS.amenities * matchedFeatures.length) / mustHave.length);
  criteria.push({
    key: "amenities",
    label: "امکانات کلیدی",
    weight: MATCH_WEIGHTS.amenities,
    earned: amenitiesEarned,
    met: amenitiesMet,
    detail:
      mustHave.length === 0
        ? "امکانات خاصی درخواست نشده است"
        : amenitiesMet
          ? "همه امکانات مورد نیاز موجود است"
          : `${faNumber(matchedFeatures.length)} از ${faNumber(
              mustHave.length,
            )} امکان مورد نیاز موجود است`,
  });

  const earned = criteria.reduce((sum, criterion) => sum + criterion.earned, 0);
  const possible = criteria.reduce((sum, criterion) => sum + criterion.weight, 0);
  const score = Math.round((earned / possible) * 100);
  const quality = getMatchQuality(score);

  return {
    score,
    quality,
    qualityMeta: MATCH_QUALITY_META[quality],
    criteria,
    matchedCount: criteria.filter((criterion) => criterion.met).length,
    criteriaCount: criteria.length,
  };
}

export function getTopPropertyMatches(
  properties,
  customer,
  { activeOnly = true, limit = 4 } = {},
) {
  if (!customer) return [];
  return properties
    .filter((property) => {
      if (!activeOnly) return true;
      return property.status === "active";
    })
    .map((property) => ({
      property,
      match: calculateMatch(property, customer),
    }))
    .sort((a, b) => b.match.score - a.match.score)
    .slice(0, limit);
}
