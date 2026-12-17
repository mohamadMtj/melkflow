export const TEHRAN_TIME_ZONE = "Asia/Tehran";

const dayKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TEHRAN_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Returns the Tehran calendar date as YYYY-MM-DD. */
export function toDateKey(date = new Date()) {
  const parts = dayKeyFormatter.formatToParts(date);
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

export function todayKey() {
  return toDateKey(new Date());
}

export function addDays(dateKey, amount) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  return date.toISOString().slice(0, 10);
}

export function addDaysToToday(amount) {
  return addDays(todayKey(), amount);
}

/** Positive when toKey is in the future relative to fromKey. */
export function daysBetween(fromKey, toKey) {
  const from = Date.parse(`${fromKey}T00:00:00Z`);
  const to = Date.parse(`${toKey}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

export function dateFromKey(dateKey) {
  return new Date(`${dateKey}T12:00:00+03:30`);
}

export function isValidDateKey(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** A fixed-time instant on a day offset from today, expressed as ISO. */
export function pastDateTime(daysAgo, time = "10:00") {
  const key = addDaysToToday(-Math.abs(daysAgo));
  return new Date(`${key}T${time}:00+03:30`).toISOString();
}

export function futureDateTime(daysAhead, time = "10:00") {
  const key = addDaysToToday(daysAhead);
  return new Date(`${key}T${time}:00+03:30`).toISOString();
}

export function dateTimeFromKey(dateKey, time = "10:00") {
  return new Date(`${dateKey}T${time}:00+03:30`).toISOString();
}

export function hoursAgo(hours) {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

export function nowIso() {
  return new Date().toISOString();
}
