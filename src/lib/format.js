import { TEHRAN_TIME_ZONE, dateFromKey, daysBetween, todayKey } from "./dates";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function toPersianDigits(value) {
  return String(value ?? "").replace(/[0-9]/g, (digit) => PERSIAN_DIGITS[Number(digit)]);
}

export function normalizeDigits(value) {
  return String(value ?? "")
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/[٬,]/g, "")
    .replace(/٫/g, ".")
    .trim();
}

export function parseInteger(value) {
  const normalized = normalizeDigits(value).replace(/[^\d]/g, "");
  return normalized ? Number(normalized) : null;
}

export function faNumber(value, options = {}) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("fa-IR", {
    maximumFractionDigits: 0,
    ...options,
  }).format(amount);
}

export function formatArea(value, { unit = "متر" } = {}) {
  if (value === null || value === undefined || value === "") return "—";
  return `${faNumber(value)} ${unit}`;
}

export function formatCount(value, label) {
  return `${faNumber(value)} ${label}`;
}

export function formatToman(value, { compact = false, currency = true, fallback = "—" } = {}) {
  if (value === null || value === undefined || value === "") return fallback;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return fallback;

  let formatted;
  if (compact && amount >= 1_000_000_000) {
    const billions = amount / 1_000_000_000;
    formatted = `${faNumber(billions, {
      maximumFractionDigits: Number.isInteger(billions) ? 0 : 1,
    })} میلیارد`;
  } else if (compact && amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    formatted = `${faNumber(millions, {
      maximumFractionDigits: Number.isInteger(millions) ? 0 : 1,
    })} میلیون`;
  } else {
    formatted = faNumber(amount);
  }

  return currency ? `${formatted} تومان` : formatted;
}

export function getPropertyPriceLines(property, { compact = false } = {}) {
  if (!property) return { primary: "—", secondary: null };

  if (property.dealType === "rent") {
    return {
      primary: `ودیعه ${formatToman(property.deposit, { compact })}`,
      secondary: `اجاره ماهانه ${formatToman(property.monthlyRent, { compact })}`,
    };
  }

  const primary = formatToman(property.price, { compact });
  const secondary =
    property.price && property.area
      ? `هر متر ${formatToman(Math.round(property.price / property.area), { compact: true })}`
      : null;

  return { primary, secondary };
}

export function getRequirementBudgetLabel(requirements = {}, { compact = true } = {}) {
  if (requirements.dealType === "rent") {
    const parts = [];
    if (requirements.depositMax) {
      parts.push(`ودیعه تا ${formatToman(requirements.depositMax, { compact })}`);
    }
    if (requirements.monthlyRentMax) {
      parts.push(`اجاره تا ${formatToman(requirements.monthlyRentMax, { compact })}`);
    }
    return parts.length ? parts.join(" / ") : "بدون سقف بودجه";
  }

  return requirements.budgetMax
    ? `تا ${formatToman(requirements.budgetMax, { compact })}`
    : "بدون سقف بودجه";
}

export function formatLocations(locations = [], { max = 2 } = {}) {
  if (!locations.length) return "بدون محدودیت مکانی";
  if (locations.length <= max) return locations.join("، ");
  return `${locations.slice(0, max).join("، ")} +${faNumber(locations.length - max)}`;
}

const persianDateFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: TEHRAN_TIME_ZONE,
  calendar: "persian",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const persianDateFullFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: TEHRAN_TIME_ZONE,
  calendar: "persian",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const persianShortDateFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: TEHRAN_TIME_ZONE,
  calendar: "persian",
  day: "numeric",
  month: "long",
});

const persianDateTimeFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: TEHRAN_TIME_ZONE,
  calendar: "persian",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatJalaliDate(dateKey, { short = false, weekday = false } = {}) {
  if (!dateKey) return "—";
  const date = dateFromKey(dateKey);
  if (weekday) return persianDateFullFormatter.format(date);
  if (short) return persianShortDateFormatter.format(date);
  return persianDateFormatter.format(date);
}

export function formatJalaliDateTime(isoOrDateKey) {
  if (!isoOrDateKey) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDateKey)) {
    return persianDateFormatter.format(dateFromKey(isoOrDateKey));
  }
  return persianDateTimeFormatter.format(new Date(isoOrDateKey));
}

export function formatRelativeDay(dateKey) {
  if (!dateKey) return "—";
  const difference = daysBetween(todayKey(), dateKey);
  if (difference === 0) return "امروز";
  if (difference === 1) return "فردا";
  if (difference === -1) return "دیروز";
  return formatJalaliDate(dateKey, { weekday: true });
}

export function formatRelativeDayWithDate(dateKey) {
  if (!dateKey) return "—";
  const difference = daysBetween(todayKey(), dateKey);
  if (difference === 0) return "امروز";
  if (difference === 1) return "فردا";
  if (difference === -1) return "دیروز";
  if (difference < 0) return `${faNumber(Math.abs(difference))} روز پیش`;
  return `${faNumber(difference)} روز دیگر`;
}

export function formatClock(time) {
  if (!time) return "";
  return toPersianDigits(time);
}

const relativeTimeFormatter = new Intl.RelativeTimeFormat("fa-IR", { numeric: "auto" });

export function formatRelativeTime(iso) {
  if (!iso) return "—";
  const difference = new Date(iso).getTime() - Date.now();
  const minutes = Math.round(difference / 60_000);
  if (Math.abs(minutes) < 1) return "همین حالا";
  if (Math.abs(minutes) < 60) return relativeTimeFormatter.format(minutes, "minute");

  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relativeTimeFormatter.format(hours, "hour");

  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return relativeTimeFormatter.format(days, "day");

  const months = Math.round(days / 30);
  return relativeTimeFormatter.format(months, "month");
}

export function formatPhone(phone) {
  const digits = normalizeDigits(phone).replace(/\D/g, "");
  if (digits.length === 11) {
    return toPersianDigits(`${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`);
  }
  return toPersianDigits(digits);
}

export function getInitials(name = "") {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "؟";
  return words
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

export function normalizeText(value) {
  return normalizeDigits(String(value ?? ""))
    .toLowerCase()
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\s]+/g, " ")
    .trim();
}

export function formatPercent(value) {
  return `${faNumber(value)}٪`;
}
