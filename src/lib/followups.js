import { daysBetween, toDateKey, todayKey } from "./dates";
import { formatClock, formatRelativeDayWithDate, faNumber } from "./format";

export const FOLLOWUP_BUCKET_META = {
  overdue: { label: "عقب‌افتاده", tone: "danger" },
  today: { label: "امروز", tone: "warning" },
  upcoming: { label: "پیش‌رو", tone: "neutral" },
  done: { label: "انجام‌شده", tone: "success" },
};

export function getFollowupBucket(followup, referenceKey = todayKey()) {
  if (followup.status === "done") return "done";
  const difference = daysBetween(referenceKey, followup.dueDate);
  if (difference < 0) return "overdue";
  if (difference === 0) return "today";
  return "upcoming";
}

export function sortFollowupsByDue(list) {
  return [...list].sort((a, b) => {
    const dateDifference = a.dueDate.localeCompare(b.dueDate);
    if (dateDifference !== 0) return dateDifference;
    return (a.dueTime || "00:00").localeCompare(b.dueTime || "00:00");
  });
}

export function getFollowupBuckets(followups) {
  const referenceKey = todayKey();
  const buckets = { overdue: [], today: [], upcoming: [], done: [] };

  for (const followup of followups) {
    buckets[getFollowupBucket(followup, referenceKey)].push(followup);
  }

  buckets.overdue = sortFollowupsByDue(buckets.overdue);
  buckets.today = sortFollowupsByDue(buckets.today);
  buckets.upcoming = sortFollowupsByDue(buckets.upcoming);
  buckets.done = [...buckets.done].sort((a, b) =>
    String(b.completedAt || "").localeCompare(String(a.completedAt || "")),
  );
  return buckets;
}

export function getFollowupCounts(followups) {
  const buckets = getFollowupBuckets(followups);
  return {
    overdue: buckets.overdue.length,
    today: buckets.today.length,
    upcoming: buckets.upcoming.length,
    done: buckets.done.length,
    pending: buckets.overdue.length + buckets.today.length + buckets.upcoming.length,
    total: followups.length,
  };
}

export function getPendingFollowups(followups) {
  return sortFollowupsByDue(followups.filter((followup) => followup.status !== "done"));
}

export function getFollowupDueLabel(followup) {
  if (!followup) return "—";
  if (followup.status === "done" && followup.completedAt) {
    return `تکمیل: ${formatRelativeDayWithDate(toDateKey(new Date(followup.completedAt)))}`;
  }
  const days = daysBetween(todayKey(), followup.dueDate);
  const relative = formatRelativeDayWithDate(followup.dueDate);
  const time = followup.dueTime ? `، ${formatClock(followup.dueTime)}` : "";

  if (days < 0) {
    return `${faNumber(Math.abs(days))} روز گذشته${time}`;
  }
  return `${relative}${time}`;
}

export function getFollowupShortDueLabel(followup) {
  if (!followup) return "—";
  return `${formatRelativeDayWithDate(followup.dueDate)}${
    followup.dueTime ? `، ${formatClock(followup.dueTime)}` : ""
  }`;
}
