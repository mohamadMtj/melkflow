import { DEAL_TYPES, PROPERTY_TYPES } from "../../data/constants.js";
import { daysBetween, toDateKey } from "../dates.js";
import { normalizePhoneDigits } from "../phone.js";
import {
  DATA_QUALITY_META,
  FOLLOWUP_ALERT_META,
  INSUFFICIENT_DATA_MESSAGE,
  INTELLIGENCE_CONFIG,
  MATCH_LEVEL_META,
  OPPORTUNITY_TYPE_META,
  SEVERITY_META,
} from "./constants.js";

function toNum(val) {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "bigint") return Number(val);
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function diffDaysFromNow(isoOrDate, now) {
  if (!isoOrDate) return null;
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((now.getTime() - d.getTime()) / 86_400_000));
}

function propertyHasFeature(property, feature) {
  const f = String(feature || "").trim();
  if (!f) return false;
  if (f === "پارکینگ") return Number(property.parking) > 0;
  if (f === "آسانسور") return Boolean(property.hasElevator);
  if (f === "انباری" || f === "انبار") return Boolean(property.hasStorage);
  return Array.isArray(property.amenities)
    ? property.amenities.some((a) => String(a).includes(f.replace("انباری", "انبار")))
    : false;
}

/**
 * Strict, explainable customer-property matching.
 * NEVER treats unknown/unspecified requirements as matching values!
 */
export function evaluateIntelligenceMatch(
  property,
  requirement,
  config = INTELLIGENCE_CONFIG,
) {
  if (!property || !requirement) {
    return {
      score: null,
      level: "insufficient",
      levelMeta: MATCH_LEVEL_META.insufficient,
      insufficientData: true,
      message: INSUFFICIENT_DATA_MESSAGE,
      specifiedCount: 0,
      matchedCriteria: [],
      conflictingCriteria: [],
      missingCriteria: [],
      unspecifiedCriteria: [],
    };
  }

  const w = config.matchWeights;
  const matchedCriteria = [];
  const conflictingCriteria = [];
  const missingCriteria = [];
  const unspecifiedCriteria = [];

  let earnedWeight = 0;
  let evaluatedWeight = 0;

  // 1. Deal type (specified only when present on requirement)
  if (requirement.dealType) {
    if (!property.dealType) {
      missingCriteria.push({ key: "dealType", label: "نوع معامله", detail: "نوع معامله ملک ثبت نشده است" });
    } else {
      evaluatedWeight += w.dealType;
      if (requirement.dealType === property.dealType) {
        earnedWeight += w.dealType;
        matchedCriteria.push({
          key: "dealType",
          label: "نوع معامله",
          detail: `نوع معامله (${DEAL_TYPES[property.dealType] || property.dealType}) منطبق است`,
        });
      } else {
        conflictingCriteria.push({
          key: "dealType",
          label: "نوع معامله",
          detail: `مشتری متقاضی ${DEAL_TYPES[requirement.dealType] || requirement.dealType} است اما ملک ${DEAL_TYPES[property.dealType] || property.dealType} است`,
        });
      }
    }
  } else {
    unspecifiedCriteria.push({ key: "dealType", label: "نوع معامله" });
  }

  // 2. Property type
  if (requirement.propertyType) {
    if (!property.propertyType) {
      missingCriteria.push({ key: "propertyType", label: "نوع ملک", detail: "نوع ملک ثبت نشده است" });
    } else {
      evaluatedWeight += w.propertyType;
      if (requirement.propertyType === property.propertyType) {
        earnedWeight += w.propertyType;
        matchedCriteria.push({
          key: "propertyType",
          label: "نوع ملک",
          detail: `نوع ملک (${PROPERTY_TYPES[property.propertyType] || property.propertyType}) منطبق است`,
        });
      } else {
        conflictingCriteria.push({
          key: "propertyType",
          label: "نوع ملک",
          detail: `مشتری ${PROPERTY_TYPES[requirement.propertyType] || requirement.propertyType} می‌خواهد اما ملک ${PROPERTY_TYPES[property.propertyType] || property.propertyType} است`,
        });
      }
    }
  } else {
    unspecifiedCriteria.push({ key: "propertyType", label: "نوع ملک" });
  }

  // 3. Budget (strictly never assumes match if missing on either side)
  if (requirement.dealType === "rent") {
    const depMax = toNum(requirement.depositMax);
    const rentMax = toNum(requirement.monthlyRentMax);
    if (!depMax && !rentMax) {
      unspecifiedCriteria.push({ key: "budget", label: "بودجه رهن و اجاره" });
    } else if (property.dealType !== "rent") {
      evaluatedWeight += w.budget;
      conflictingCriteria.push({
        key: "budget",
        label: "بودجه",
        detail: "بودجه رهن/اجاره با فایل فروش قابل مقایسه نیست",
      });
    } else {
      const propDep = toNum(property.deposit);
      const propRent = toNum(property.monthlyRent);
      const hasDepPair = Boolean(depMax) && propDep !== null;
      const hasRentPair = Boolean(rentMax) && propRent !== null;

      if (!hasDepPair && !hasRentPair) {
        missingCriteria.push({
          key: "budget",
          label: "بودجه",
          detail: "ودیعه یا اجاره ملک برای مقایسه با بودجه ثبت نشده است",
        });
      } else {
        evaluatedWeight += w.budget;
        const checks = [];
        if (hasDepPair) checks.push(propDep <= depMax);
        if (hasRentPair) checks.push(propRent <= rentMax);
        const passed = checks.filter(Boolean).length;
        if (passed === checks.length) {
          earnedWeight += w.budget;
          matchedCriteria.push({
            key: "budget",
            label: "بودجه",
            detail: "ودیعه و/یا اجاره در محدوده بودجه مشتری است",
          });
        } else if (passed > 0) {
          earnedWeight += Math.round(w.budget * 0.5);
          conflictingCriteria.push({
            key: "budget",
            label: "بودجه",
            detail: "بخشی از شرایط ودیعه/اجاره بالاتر از سقف بودجه مشتری است",
          });
        } else {
          conflictingCriteria.push({
            key: "budget",
            label: "بودجه",
            detail: "ودیعه و اجاره ملک بالاتر از سقف بودجه مشتری است",
          });
        }
      }
    }
  } else {
    const budgetMax = toNum(requirement.budgetMax);
    if (!budgetMax) {
      unspecifiedCriteria.push({ key: "budget", label: "سقف بودجه" });
    } else if (property.dealType !== "sale") {
      evaluatedWeight += w.budget;
      conflictingCriteria.push({
        key: "budget",
        label: "بودجه",
        detail: "بودجه خرید با فایل اجاره قابل مقایسه نیست",
      });
    } else {
      const price = toNum(property.price);
      if (price === null || price <= 0) {
        missingCriteria.push({
          key: "budget",
          label: "بودجه",
          detail: "قیمت ملک ثبت نشده است",
        });
      } else {
        evaluatedWeight += w.budget;
        if (price <= budgetMax) {
          earnedWeight += w.budget;
          matchedCriteria.push({
            key: "budget",
            label: "بودجه",
            detail: "قیمت ملک در محدوده بودجه مشتری است",
          });
        } else {
          const overPct = ((price - budgetMax) / budgetMax) * 100;
          if (overPct <= 10) {
            earnedWeight += Math.round(w.budget * 0.5);
            conflictingCriteria.push({
              key: "budget",
              label: "بودجه",
              detail: `قیمت حدود ${Math.round(overPct)}٪ بالاتر از سقف بودجه است`,
            });
          } else {
            conflictingCriteria.push({
              key: "budget",
              label: "بودجه",
              detail: `قیمت حدود ${Math.round(overPct)}٪ بالاتر از سقف بودجه است`,
            });
          }
        }
      }
    }
  }

  // 4. Location (district)
  const locs = Array.isArray(requirement.locations)
    ? requirement.locations.filter(Boolean)
    : [];
  if (locs.length === 0) {
    unspecifiedCriteria.push({ key: "location", label: "منطقه مورد نظر" });
  } else if (!property.district) {
    missingCriteria.push({ key: "location", label: "منطقه", detail: "محله/منطقه ملک ثبت نشده است" });
  } else {
    evaluatedWeight += w.location;
    if (locs.includes(property.district)) {
      earnedWeight += w.location;
      matchedCriteria.push({
        key: "location",
        label: "منطقه",
        detail: `محله ${property.district} در مناطق مورد نظر مشتری است`,
      });
    } else {
      conflictingCriteria.push({
        key: "location",
        label: "منطقه",
        detail: `محله ${property.district} در لیست مناطق درخواستی مشتری نیست`,
      });
    }
  }

  // 5. Area
  const minArea = toNum(requirement.minArea) || 0;
  if (minArea <= 0) {
    unspecifiedCriteria.push({ key: "area", label: "حداقل متراژ" });
  } else {
    const area = toNum(property.area);
    if (area === null || area <= 0) {
      missingCriteria.push({ key: "area", label: "متراژ", detail: "متراژ ملک ثبت نشده است" });
    } else {
      evaluatedWeight += w.area;
      if (area >= minArea) {
        earnedWeight += w.area;
        matchedCriteria.push({
          key: "area",
          label: "متراژ",
          detail: `متراژ (${area} متر) حداقل نیاز (${minArea} متر) را پوشش می‌دهد`,
        });
      } else {
        const shortfall = ((minArea - area) / minArea) * 100;
        if (shortfall <= 10) {
          earnedWeight += Math.round(w.area * 0.5);
        }
        conflictingCriteria.push({
          key: "area",
          label: "متراژ",
          detail: `متراژ ملک (${area} متر) کمتر از حداقل نیاز (${minArea} متر) است`,
        });
      }
    }
  }

  // 6. Bedrooms
  const minBedrooms = toNum(requirement.minBedrooms) || 0;
  if (minBedrooms <= 0) {
    unspecifiedCriteria.push({ key: "bedrooms", label: "تعداد خواب" });
  } else if (property.bedrooms === null || property.bedrooms === undefined) {
    missingCriteria.push({ key: "bedrooms", label: "تعداد خواب", detail: "تعداد اتاق ثبت نشده است" });
  } else {
    evaluatedWeight += w.bedrooms;
    const rooms = Number(property.bedrooms);
    if (rooms >= minBedrooms) {
      earnedWeight += w.bedrooms;
      matchedCriteria.push({
        key: "bedrooms",
        label: "تعداد خواب",
        detail: `تعداد خواب (${rooms}) مطابق حداقل نیاز (${minBedrooms}) است`,
      });
    } else {
      if (minBedrooms - rooms === 1) {
        earnedWeight += Math.round(w.bedrooms * 0.4);
      }
      conflictingCriteria.push({
        key: "bedrooms",
        label: "تعداد خواب",
        detail: `تعداد خواب ملک (${rooms}) کمتر از نیاز مشتری (${minBedrooms}) است`,
      });
    }
  }

  // 7. Amenities (mustHave)
  const mustHave = Array.isArray(requirement.mustHave)
    ? requirement.mustHave.filter(Boolean)
    : [];
  if (mustHave.length === 0) {
    unspecifiedCriteria.push({ key: "amenities", label: "امکانات ضروری" });
  } else {
    evaluatedWeight += w.amenities;
    const found = mustHave.filter((f) => propertyHasFeature(property, f));
    const missing = mustHave.filter((f) => !propertyHasFeature(property, f));
    earnedWeight += Math.round((w.amenities * found.length) / mustHave.length);
    if (missing.length === 0) {
      matchedCriteria.push({
        key: "amenities",
        label: "امکانات ضروری",
        detail: `تمام امکانات ضروری (${found.join("، ")}) موجود است`,
      });
    } else {
      conflictingCriteria.push({
        key: "amenities",
        label: "امکانات ضروری",
        detail: `امکانات ناموجود یا ثبت‌نشده: ${missing.join("، ")}`,
      });
    }
  }

  const specifiedCount = matchedCriteria.length + conflictingCriteria.length;
  if (specifiedCount < config.matchThresholds.minSpecifiedCriteria || evaluatedWeight <= 0) {
    return {
      score: null,
      level: "insufficient",
      levelMeta: MATCH_LEVEL_META.insufficient,
      insufficientData: true,
      message: INSUFFICIENT_DATA_MESSAGE,
      specifiedCount,
      matchedCriteria,
      conflictingCriteria,
      missingCriteria,
      unspecifiedCriteria,
    };
  }

  const score = Math.round((earnedWeight / evaluatedWeight) * 100);
  let level = "weak";
  if (score >= config.matchThresholds.excellent) level = "excellent";
  else if (score >= config.matchThresholds.strong) level = "strong";
  else if (score >= config.matchThresholds.good) level = "good";

  return {
    score,
    level,
    levelMeta: MATCH_LEVEL_META[level],
    insufficientData: false,
    message: null,
    specifiedCount,
    matchedCriteria,
    conflictingCriteria,
    missingCriteria,
    unspecifiedCriteria,
  };
}

export function evaluatePriorityCustomer(
  customer,
  {
    visits = [],
    interactions = [],
    followups = [],
    bestMatchScore = null,
    periodDays = INTELLIGENCE_CONFIG.defaultPeriodDays,
    now = new Date(),
    todayDateKey = toDateKey(now),
  } = {},
  config = INTELLIGENCE_CONFIG,
) {
  const pw = config.priorityWeights;
  const reasons = [];
  let score = 0;

  const recentVisits = visits.filter((v) => {
    if (v.status === "cancelled" || v.status === "no_show") return false;
    const days = diffDaysFromNow(v.visitedAt, now);
    return days !== null && days <= periodDays;
  });

  const hasLiked = recentVisits.some((v) =>
    (v.items || []).some((it) => it.decision === "liked"),
  );
  const hasHighInterest = recentVisits.some((v) =>
    (v.items || []).some((it) => it.interestLevel === "high"),
  );
  const hasConsidering = recentVisits.some((v) =>
    (v.items || []).some((it) => it.decision === "considering"),
  );

  if (hasLiked) {
    score += pw.recentLikedVisit;
    reasons.push({
      code: "recent_liked_visit",
      label: "در بازدید اخیر، حداقل یک ملک را پسندیده است",
      points: pw.recentLikedVisit,
      basis: "verified",
    });
  }
  if (hasHighInterest) {
    score += pw.recentHighInterestVisit;
    reasons.push({
      code: "recent_high_interest",
      label: "علاقه‌مندی بالا در بازدید اخیر ثبت شده است",
      points: pw.recentHighInterestVisit,
      basis: "verified",
    });
  } else if (!hasLiked && hasConsidering) {
    score += pw.recentConsideringVisit;
    reasons.push({
      code: "recent_considering_visit",
      label: "ملکی را در وضعیت «در حال بررسی» دارد",
      points: pw.recentConsideringVisit,
      basis: "verified",
    });
  }

  const reqCount = Array.isArray(customer.requirements) ? customer.requirements.length : 0;
  if (reqCount > 0) {
    score += pw.activeRequirement;
    reasons.push({
      code: "active_requirement",
      label: "نیازمندی فعال ملکی در پرونده ثبت شده است",
      points: pw.activeRequirement,
      basis: "verified",
    });
  }

  if (bestMatchScore !== null) {
    if (bestMatchScore >= config.matchThresholds.strong) {
      score += pw.strongPropertyMatch;
      reasons.push({
        code: "strong_match",
        label: `حداقل یک ملک با تطابق قوی (${bestMatchScore}٪) موجود است`,
        points: pw.strongPropertyMatch,
        basis: "inferred",
      });
    } else if (bestMatchScore >= config.matchThresholds.good) {
      score += pw.goodPropertyMatch;
      reasons.push({
        code: "good_match",
        label: `ملک مطابق مناسب (${bestMatchScore}٪) یافت شده است`,
        points: pw.goodPropertyMatch,
        basis: "inferred",
      });
    }
  }

  const meaningfulTypes = new Set(["call", "meeting", "visit", "proposal"]);
  const hasRecentInteraction = interactions.some((i) => {
    if (!meaningfulTypes.has(i.type)) return false;
    const d = diffDaysFromNow(i.createdAt, now);
    return d !== null && d <= config.thresholds.recentInteractionDays;
  });
  if (hasRecentInteraction) {
    score += pw.recentMeaningfulInteraction;
    reasons.push({
      code: "recent_interaction",
      label: `تعامل مؤثر (تماس/جلسه/بازدید/پیشنهاد) در ${config.thresholds.recentInteractionDays} روز اخیر ثبت شده است`,
      points: pw.recentMeaningfulInteraction,
      basis: "verified",
    });
  }

  const pendingFollowups = followups.filter((f) => f.status === "pending");
  const hasOverdue = pendingFollowups.some((f) => f.dueDate && f.dueDate < todayDateKey);
  const hasToday = pendingFollowups.some((f) => f.dueDate === todayDateKey);
  if (hasOverdue) {
    score += pw.overdueFollowUp;
    reasons.push({
      code: "overdue_followup",
      label: "دارای پیگیری عقب‌افتاده است",
      points: pw.overdueFollowUp,
      basis: "verified",
    });
  } else if (hasToday) {
    score += pw.todayFollowUp;
    reasons.push({
      code: "today_followup",
      label: "دارای پیگیری با سررسید امروز است",
      points: pw.todayFollowUp,
      basis: "verified",
    });
  }

  const daysSinceContact = diffDaysFromNow(customer.lastContactAt, now);
  const isOpenCustomer = customer.status !== "closed";
  if (isOpenCustomer && daysSinceContact !== null && daysSinceContact >= config.thresholds.noContactHighDays) {
    score += pw.noContactHighDays;
    reasons.push({
      code: "no_contact_high",
      label: `${daysSinceContact} روز از آخرین تماس گذشته است`,
      points: pw.noContactHighDays,
      basis: "verified",
    });
  } else if (isOpenCustomer && daysSinceContact !== null && daysSinceContact >= config.thresholds.noContactMediumDays) {
    score += pw.noContactMediumDays;
    reasons.push({
      code: "no_contact_medium",
      label: `${daysSinceContact} روز از آخرین تماس گذشته است`,
      points: pw.noContactMediumDays,
      basis: "verified",
    });
  }

  if (customer.priority === "high" && isOpenCustomer) {
    score += pw.recordedHighPriority;
    reasons.push({
      code: "recorded_high_priority",
      label: "اولویت پرونده توسط مشاور روی «فوری» تنظیم شده است",
      points: pw.recordedHighPriority,
      basis: "verified",
    });
  }

  const hasAnySignal =
    reqCount > 0 ||
    recentVisits.length > 0 ||
    interactions.length > 0 ||
    pendingFollowups.length > 0 ||
    bestMatchScore !== null;

  if (!hasAnySignal) {
    return {
      customerId: customer.id,
      customerName: customer.name,
      customerStatus: customer.status,
      agentId: customer.agentId || null,
      score: null,
      category: "insufficient",
      categoryMeta: SEVERITY_META.insufficient,
      hasSufficientData: false,
      reasons: [],
      suggestedAction: "اطلاعات تماس، نیازمندی یا نتیجه اولین تماس را تکمیل کنید.",
      message: INSUFFICIENT_DATA_MESSAGE,
      daysSinceContact,
      href: `/customers/${customer.id}`,
    };
  }

  const cappedScore = Math.min(100, score);
  let category = "low";
  if (cappedScore >= config.priorityThresholds.critical) category = "critical";
  else if (cappedScore >= config.priorityThresholds.high) category = "high";
  else if (cappedScore >= config.priorityThresholds.medium) category = "medium";

  let suggestedAction = "پیگیری معمول در چرخه ارتباطی";
  if (hasOverdue) {
    suggestedAction = "رسیدگی فوری به پیگیری عقب‌افتاده و ثبت نتیجه تماس";
  } else if (hasLiked || hasHighInterest) {
    suggestedAction =
      pendingFollowups.length === 0
        ? "ثبت پیگیری بعدی برای نهایی‌سازی پیشنهاد یا مذاکره قیمت"
        : "ادامه مذاکره روی ملک پسندیده‌شده";
  } else if (hasToday) {
    suggestedAction = "انجام پیگیری برنامه‌ریزی‌شده امروز";
  } else if (bestMatchScore !== null && bestMatchScore >= config.matchThresholds.strong) {
    suggestedAction = "پیشنهاد فایل با تطابق قوی و هماهنگی بازدید";
  } else if (daysSinceContact !== null && daysSinceContact >= config.thresholds.noContactHighDays) {
    suggestedAction = "تماس احوال‌پرسی و به‌روزرسانی نیازهای مشتری";
  }

  return {
    customerId: customer.id,
    customerName: customer.name,
    customerStatus: customer.status,
    agentId: customer.agentId || null,
    score: cappedScore,
    category,
    categoryMeta: SEVERITY_META[category],
    hasSufficientData: true,
    reasons,
    suggestedAction,
    message: null,
    daysSinceContact,
    href: `/customers/${customer.id}`,
  };
}

export function evaluateFollowUpAlerts({
  followups = [],
  customers = [],
  visits = [],
  strongMatchCustomerIds = new Set(),
  now = new Date(),
  todayDateKey = toDateKey(now),
  config = INTELLIGENCE_CONFIG,
}) {
  const alerts = [];
  const pendingCustomerIds = new Set();

  for (const fu of followups) {
    if (fu.status !== "pending" || !fu.dueDate) continue;
    pendingCustomerIds.add(fu.customerId);
    const deltaDays = daysBetween(todayDateKey, fu.dueDate);

    if (deltaDays < 0) {
      const overdueDays = Math.abs(deltaDays);
      const severity = overdueDays >= 3 || fu.priority === "high" ? "critical" : "high";
      alerts.push({
        id: `fu-overdue:${fu.id}`,
        alertType: "overdue",
        alertMeta: FOLLOWUP_ALERT_META.overdue,
        severity,
        severityMeta: SEVERITY_META[severity],
        basis: "verified",
        title: fu.title,
        customerId: fu.customerId,
        customerName: fu.customer?.name || null,
        propertyId: fu.propertyId || null,
        propertyTitle: fu.property?.title || null,
        agentId: fu.assigneeId || null,
        dueDate: fu.dueDate,
        dueTime: fu.dueTime || null,
        daysDelta: -overdueDays,
        reasons: [`این پیگیری ${overdueDays} روز از تاریخ سررسید (${fu.dueDate}) گذشته است.`],
        suggestedAction: "همین امروز با مشتری تماس گرفته و نتیجه را در صفحه پیگیری‌ها ثبت کنید.",
        href: "/follow-ups",
        customerHref: `/customers/${fu.customerId}`,
      });
    } else if (deltaDays === 0) {
      alerts.push({
        id: `fu-today:${fu.id}`,
        alertType: "due_today",
        alertMeta: FOLLOWUP_ALERT_META.due_today,
        severity: fu.priority === "high" ? "high" : "medium",
        severityMeta: SEVERITY_META[fu.priority === "high" ? "high" : "medium"],
        basis: "verified",
        title: fu.title,
        customerId: fu.customerId,
        customerName: fu.customer?.name || null,
        propertyId: fu.propertyId || null,
        propertyTitle: fu.property?.title || null,
        agentId: fu.assigneeId || null,
        dueDate: fu.dueDate,
        dueTime: fu.dueTime || null,
        daysDelta: 0,
        reasons: [`سررسید این پیگیری امروز (${fu.dueDate}) است.`],
        suggestedAction: "پیگیری امروز را انجام داده و وضعیت آن را به‌روزرسانی کنید.",
        href: "/follow-ups",
        customerHref: `/customers/${fu.customerId}`,
      });
    } else if (deltaDays <= config.thresholds.approachingFollowUpDays) {
      alerts.push({
        id: `fu-approaching:${fu.id}`,
        alertType: "approaching",
        alertMeta: FOLLOWUP_ALERT_META.approaching,
        severity: "low",
        severityMeta: SEVERITY_META.low,
        basis: "verified",
        title: fu.title,
        customerId: fu.customerId,
        customerName: fu.customer?.name || null,
        propertyId: fu.propertyId || null,
        propertyTitle: fu.property?.title || null,
        agentId: fu.assigneeId || null,
        dueDate: fu.dueDate,
        dueTime: fu.dueTime || null,
        daysDelta: deltaDays,
        reasons: [`سررسید این پیگیری ${deltaDays} روز دیگر است.`],
        suggestedAction: "اطلاعات یا فایل‌های مورد نیاز را پیش از موعد آماده کنید.",
        href: "/follow-ups",
        customerHref: `/customers/${fu.customerId}`,
      });
    }
  }

  const likedCustomerIds = new Set();
  for (const v of visits) {
    if (v.status === "cancelled" || v.status === "no_show") continue;
    if ((v.items || []).some((it) => it.decision === "liked" || it.interestLevel === "high")) {
      likedCustomerIds.add(v.customerId);
    }
  }

  for (const c of customers) {
    if (c.status === "closed") continue;
    const daysSince = diffDaysFromNow(c.lastContactAt, now);
    const isImportant =
      c.priority === "high" ||
      likedCustomerIds.has(c.id) ||
      strongMatchCustomerIds.has(c.id);

    if (isImportant && !pendingCustomerIds.has(c.id)) {
      const reasons = [];
      if (likedCustomerIds.has(c.id)) reasons.push("بازدید مثبت یا علاقه‌مندی بالا ثبت شده است.");
      if (strongMatchCustomerIds.has(c.id)) reasons.push("فایل با تطابق قوی برای این مشتری وجود دارد.");
      if (c.priority === "high") reasons.push("اولویت پرونده «فوری» است.");
      reasons.push("هیچ پیگیری باز/زمان‌بندی‌شده‌ای ثبت نشده است.");

      alerts.push({
        id: `fu-missing:${c.id}`,
        alertType: "important_no_followup",
        alertMeta: FOLLOWUP_ALERT_META.important_no_followup,
        severity: "high",
        severityMeta: SEVERITY_META.high,
        basis: "inferred",
        title: `فرصت مهم بدون پیگیری: ${c.name}`,
        customerId: c.id,
        customerName: c.name,
        propertyId: null,
        propertyTitle: null,
        agentId: c.agentId || null,
        dueDate: null,
        dueTime: null,
        daysDelta: null,
        reasons,
        suggestedAction: "برای جلوگیری از از دست رفتن فرصت، یک پیگیری جدید زمان‌بندی کنید.",
        href: `/customers/${c.id}`,
        customerHref: `/customers/${c.id}`,
      });
    } else if (daysSince !== null && daysSince >= config.thresholds.noContactHighDays && !pendingCustomerIds.has(c.id)) {
      alerts.push({
        id: `fu-stale-contact:${c.id}`,
        alertType: "no_recent_contact",
        alertMeta: FOLLOWUP_ALERT_META.no_recent_contact,
        severity: "medium",
        severityMeta: SEVERITY_META.medium,
        basis: "verified",
        title: `بدون تماس اخیر: ${c.name}`,
        customerId: c.id,
        customerName: c.name,
        propertyId: null,
        propertyTitle: null,
        agentId: c.agentId || null,
        dueDate: null,
        dueTime: null,
        daysDelta: -daysSince,
        reasons: [`${daysSince} روز از آخرین تماس ثبت‌شده با این مشتری گذشته است.`],
        suggestedAction: "وضعیت جستجو و علاقه مشتری را با یک تماس کوتاه پیگیری کنید.",
        href: `/customers/${c.id}`,
        customerHref: `/customers/${c.id}`,
      });
    }
  }

  return alerts.sort((a, b) => (b.severityMeta.rank || 0) - (a.severityMeta.rank || 0));
}

export function evaluateStaleProperties({
  properties = [],
  recentActivityByPropertyId = new Map(),
  matchCountByPropertyId = null, // null when caller cannot view customers
  periodDays = INTELLIGENCE_CONFIG.defaultPeriodDays,
  now = new Date(),
  config = INTELLIGENCE_CONFIG,
}) {
  const results = [];

  for (const prop of properties) {
    if (prop.status !== "active") continue;
    const daysSinceCreated = diffDaysFromNow(prop.createdAt, now) ?? 0;
    const daysSinceUpdated = diffDaysFromNow(prop.updatedAt, now) ?? 0;
    const recentActivityCount = recentActivityByPropertyId.get(prop.id) || 0;
    const matchCount = matchCountByPropertyId ? matchCountByPropertyId.get(prop.id) || 0 : null;

    const reasons = [];
    const missingFields = [];
    let score = 0;

    if (daysSinceCreated >= config.thresholds.veryStaleListingDays) {
      score += 35;
      reasons.push({
        label: `${daysSinceCreated} روز از ثبت فایل گذشته است`,
        basis: "verified",
      });
    } else if (daysSinceCreated >= config.thresholds.staleListingDays) {
      score += 20;
      reasons.push({
        label: `${daysSinceCreated} روز از ثبت فایل گذشته است`,
        basis: "verified",
      });
    }

    if (daysSinceUpdated >= config.thresholds.staleUpdateDays) {
      score += 15;
      reasons.push({
        label: `${daysSinceUpdated} روز بدون به‌روزرسانی اطلاعات بوده است`,
        basis: "verified",
      });
    }

    if (recentActivityCount === 0 && daysSinceCreated >= 14) {
      score += 20;
      reasons.push({
        label: `در ${periodDays} روز اخیر بازدید یا تعاملی برای این ملک ثبت نشده است`,
        basis: "verified",
      });
    }

    if (Number(prop.inquiriesCount || 0) === 0 && daysSinceCreated >= 14) {
      score += 10;
      reasons.push({
        label: "هیچ درخواست استعلامی برای این فایل ثبت نشده است",
        basis: "verified",
      });
    }

    if (matchCount !== null && matchCount === 0 && daysSinceCreated >= 14) {
      score += 15;
      reasons.push({
        label: "با نیازمندی مشتریان فعال فعلی در محدوده دسترسی شما تطابق قوی ندارد",
        basis: "inferred",
      });
    }

    if ((prop.imageCount ?? (prop.images?.length || 0)) === 0) missingFields.push("تصویر");
    if (prop.dealType === "sale" && !toNum(prop.price)) missingFields.push("قیمت فروش");
    if (prop.dealType === "rent" && !toNum(prop.deposit) && !toNum(prop.monthlyRent)) {
      missingFields.push("ودیعه/اجاره");
    }
    if (!prop.description || prop.description.trim().length < config.thresholds.minDescriptionLength) {
      missingFields.push("توضیحات کامل");
    }

    if (missingFields.length > 0) {
      score += Math.min(15, missingFields.length * 5);
      reasons.push({
        label: `اطلاعات کلیدی ناقص است: ${missingFields.join("، ")}`,
        basis: "missing",
      });
    }

    if (reasons.length === 0 || score < 20) continue;

    let severity = "low";
    if (score >= 60) severity = "critical";
    else if (score >= 40) severity = "high";
    else if (score >= 25) severity = "medium";

    let suggestedAction = "بازبینی وضعیت و به‌روزرسانی اطلاعات فایل";
    if (missingFields.length > 0) {
      suggestedAction = `تکمیل اطلاعات ناقص (${missingFields.join("، ")}) و بازنشر فایل`;
    } else if (matchCount !== null && matchCount > 0) {
      suggestedAction = `معرفی فایل به ${matchCount} مشتری هم‌خوان در محدوده دسترسی شما`;
    } else if (recentActivityCount === 0) {
      suggestedAction = "تماس با مالک/مشاور مسئول برای بازبینی شرایط ارائه فایل";
    }

    results.push({
      propertyId: prop.id,
      code: prop.code,
      title: prop.title,
      district: prop.district,
      dealType: prop.dealType,
      agentId: prop.agentId || null,
      daysSinceCreated,
      daysSinceUpdated,
      recentActivityCount,
      inquiriesCount: Number(prop.inquiriesCount || 0),
      matchCount,
      missingFields,
      score: Math.min(100, score),
      severity,
      severityMeta: SEVERITY_META[severity],
      basis: reasons.some((r) => r.basis === "inferred") ? "inferred" : "verified",
      reasons,
      suggestedAction,
      href: `/properties/${prop.id}`,
    });
  }

  return results.sort((a, b) => b.score - a.score);
}

export function evaluateSalesOpportunities({
  visits = [],
  followups = [],
  interactions = [],
  matchPairs = [],
  properties = [],
  transactions = [],
  canViewVisits = false,
  canViewFollowups = false,
  canViewTransactions = false,
  canCrossMatch = false,
  now = new Date(),
  config = INTELLIGENCE_CONFIG,
}) {
  const opportunities = [];
  const pendingFollowupByVisitItemId = new Set();
  const pendingFollowupByCustomerId = new Set();

  for (const fu of followups) {
    if (fu.status !== "pending") continue;
    pendingFollowupByCustomerId.add(fu.customerId);
    if (fu.visitItemId) pendingFollowupByVisitItemId.add(fu.visitItemId);
  }

  const proposedPairKeys = new Set();
  for (const i of interactions) {
    if (i.propertyId && (i.type === "proposal" || i.type === "visit")) {
      proposedPairKeys.add(`${i.customerId}:${i.propertyId}`);
    }
  }

  // 1. Visited property without subsequent follow-up / inactive interest
  if (canViewVisits) {
    for (const v of visits) {
      if (v.status === "cancelled" || v.status === "no_show") continue;
      const visitAgeDays = diffDaysFromNow(v.visitedAt, now) ?? 0;

      for (const item of v.items || []) {
        const isPositive =
          item.decision === "liked" ||
          item.decision === "considering" ||
          item.interestLevel === "high";
        if (!isPositive) continue;

        const hasFollowUp =
          pendingFollowupByVisitItemId.has(item.id) ||
          pendingFollowupByCustomerId.has(v.customerId);

        if (canViewFollowups && !hasFollowUp) {
          opportunities.push({
            id: `opp-visit-fu:${item.id}`,
            type: "visited_no_followup",
            typeMeta: OPPORTUNITY_TYPE_META.visited_no_followup,
            severity: item.decision === "liked" || item.interestLevel === "high" ? "critical" : "high",
            severityMeta:
              SEVERITY_META[item.decision === "liked" || item.interestLevel === "high" ? "critical" : "high"],
            basis: "verified",
            title: `بازدید بدون پیگیری: ${item.property?.title || "ملک"}`,
            customerId: v.customerId,
            customerName: v.customer?.name || null,
            propertyId: item.propertyId,
            propertyTitle: item.property?.title || null,
            agentId: v.agentId || null,
            reasons: [
              `بازدید در ${visitAgeDays} روز گذشته با نتیجه مثبت/در حال بررسی ثبت شده است.`,
              "هیچ پیگیری بازی پس از این بازدید وجود ندارد.",
            ],
            suggestedAction: "یک پیگیری مشخص متصل به این آیتم بازدید ثبت کنید.",
            href: `/customers/${v.customerId}`,
            secondaryHref: item.propertyId ? `/properties/${item.propertyId}` : null,
          });
        } else if (
          (item.decision === "liked" || item.interestLevel === "high") &&
          visitAgeDays >= config.thresholds.inactiveOpportunityDays
        ) {
          opportunities.push({
            id: `opp-interested-inactive:${item.id}`,
            type: "interested_inactive",
            typeMeta: OPPORTUNITY_TYPE_META.interested_inactive,
            severity: "high",
            severityMeta: SEVERITY_META.high,
            basis: "inferred",
            title: `علاقه‌مندی راکد: ${item.property?.title || "ملک"}`,
            customerId: v.customerId,
            customerName: v.customer?.name || null,
            propertyId: item.propertyId,
            propertyTitle: item.property?.title || null,
            agentId: v.agentId || null,
            reasons: [
              `${visitAgeDays} روز از بازدید مثبت این ملک گذشته و هنوز به معامله نرسیده است.`,
            ],
            suggestedAction: "بررسی موانع تصمیم‌گیری و تعیین گام بعدی با مشتری.",
            href: `/customers/${v.customerId}`,
            secondaryHref: item.propertyId ? `/properties/${item.propertyId}` : null,
          });
        }
      }
    }
  }

  // 2. Strong match uncontacted / unproposed + hot properties
  if (canCrossMatch) {
    const matchCountByProp = new Map();
    for (const pair of matchPairs) {
      if (pair.score < config.matchThresholds.strong) continue;
      matchCountByProp.set(pair.propertyId, (matchCountByProp.get(pair.propertyId) || 0) + 1);

      const pairKey = `${pair.customerId}:${pair.propertyId}`;
      if (!proposedPairKeys.has(pairKey)) {
        opportunities.push({
          id: `opp-match:${pair.customerId}:${pair.propertyId}`,
          type: "strong_match_uncontacted",
          typeMeta: OPPORTUNITY_TYPE_META.strong_match_uncontacted,
          severity: pair.score >= 85 ? "high" : "medium",
          severityMeta: SEVERITY_META[pair.score >= 85 ? "high" : "medium"],
          basis: "inferred",
          title: `تطابق ${pair.score}٪ معرفی‌نشده`,
          customerId: pair.customerId,
          customerName: pair.customerName,
          propertyId: pair.propertyId,
          propertyTitle: pair.propertyTitle,
          agentId: pair.customerAgentId || null,
          reasons: [
            `این فایل با ${pair.score}٪ امتیاز از معیارهای ثبت‌شده مشتری تطابق دارد.`,
            "سابقه پیشنهاد یا بازدید این فایل برای این مشتری ثبت نشده است.",
          ],
          suggestedAction: "معرفی فایل به مشتری و ثبت تعامل «پیشنهاد ملک».",
          href: `/customers/${pair.customerId}`,
          secondaryHref: `/properties/${pair.propertyId}`,
        });
      }
    }

    const propById = new Map(properties.map((p) => [p.id, p]));
    for (const [propId, count] of matchCountByProp.entries()) {
      if (count < config.thresholds.hotPropertyMinMatches) continue;
      const p = propById.get(propId);
      if (!p) continue;
      opportunities.push({
        id: `opp-hot-prop:${propId}`,
        type: "hot_property_multi_demand",
        typeMeta: OPPORTUNITY_TYPE_META.hot_property_multi_demand,
        severity: "medium",
        severityMeta: SEVERITY_META.medium,
        basis: "inferred",
        title: `ملک پرمتقاضی: ${p.title}`,
        customerId: null,
        customerName: null,
        propertyId: p.id,
        propertyTitle: p.title,
        agentId: p.agentId || null,
        reasons: [`این فایل با نیازمندی ${count} مشتری فعال تطابق قوی دارد.`],
        suggestedAction: "برنامه‌ریزی بازدیدهای هدفمند و اطلاع‌رسانی اولویت‌دار به مشتریان هم‌خوان.",
        href: `/properties/${p.id}`,
        secondaryHref: null,
      });
    }
  }

  // 3. Pending transactions needing attention (NEVER completed/cancelled, NEVER private fields)
  if (canViewTransactions) {
    for (const tx of transactions) {
      if (tx.status !== "pending") continue;
      const ageDays = diffDaysFromNow(tx.transactionDate || tx.createdAt, now) ?? 0;
      if (ageDays < config.thresholds.pendingTransactionDays) continue;

      opportunities.push({
        id: `opp-pending-tx:${tx.id}`,
        type: "pending_transaction_attention",
        typeMeta: OPPORTUNITY_TYPE_META.pending_transaction_attention,
        severity: ageDays >= 14 ? "high" : "medium",
        severityMeta: SEVERITY_META[ageDays >= 14 ? "high" : "medium"],
        basis: "verified",
        title: `معامله در جریان نیازمند پیگیری: ${tx.property?.title || "ملک"}`,
        customerId: null,
        customerName: null,
        propertyId: tx.propertyId,
        propertyTitle: tx.property?.title || null,
        agentId: tx.agentId || null,
        reasons: [`${ageDays} روز از تاریخ این معامله در جریان گذشته و هنوز نهایی یا لغو نشده است.`],
        suggestedAction: "بررسی وضعیت قرارداد و نهایی‌سازی یا تعیین تکلیف معامله در صفحه معاملات.",
        href: "/transactions",
        secondaryHref: tx.propertyId ? `/properties/${tx.propertyId}` : null,
      });
    }
  }

  return opportunities.sort((a, b) => (b.severityMeta.rank || 0) - (a.severityMeta.rank || 0));
}

export function evaluateDataQualityWarnings({
  customers = [],
  properties = [],
  activeRelationshipPropertyIds = null, // null when caller cannot view owners
  canViewCustomers = false,
  canViewProperties = false,
  canViewOwners = false,
}) {
  const warnings = [];

  if (canViewCustomers) {
    // Duplicate normalized phones across scoped customers (read-only warning!)
    const phoneMap = new Map();
    for (const c of customers) {
      const seenForCustomer = new Set();
      const candidates = [
        c.phoneNormalized || normalizePhoneDigits(c.phone),
        ...(c.extraPhones || []).map((ep) => ep.phoneNormalized || normalizePhoneDigits(ep.phone)),
      ].filter((p) => p && p.length >= 7);

      for (const norm of candidates) {
        if (seenForCustomer.has(norm)) continue;
        seenForCustomer.add(norm);
        if (!phoneMap.has(norm)) phoneMap.set(norm, []);
        phoneMap.get(norm).push({ id: c.id, name: c.name, agentId: c.agentId || null });
      }
    }

    for (const [normPhone, matches] of phoneMap.entries()) {
      if (matches.length < 2) continue;
      warnings.push({
        id: `dq-dup-phone:${normPhone}`,
        warningType: "duplicate_phone",
        typeMeta: DATA_QUALITY_META.duplicate_phone,
        severity: "high",
        severityMeta: SEVERITY_META.high,
        basis: "verified",
        title: `شماره تکراری در ${matches.length} پرونده`,
        detail: `پرونده‌های مرتبط: ${matches.map((m) => m.name).join("، ")}`,
        reasons: [
          "این شماره نرمال‌سازی‌شده در بیش از یک پرونده مشتری ثبت شده است.",
          "ممکن است شماره خانوادگی مشترک یا پرونده تکراری باشد؛ ادغام خودکار انجام نمی‌شود.",
        ],
        suggestedAction: "پرونده‌ها را دستی بررسی کنید و در صورت لزوم فقط اصلاح موردی انجام دهید.",
        href: `/customers/${matches[0].id}`,
        relatedCustomers: matches.map((m) => ({ id: m.id, name: m.name })),
        agentId: matches[0].agentId || null,
      });
    }

    for (const c of customers) {
      const norm = c.phoneNormalized || normalizePhoneDigits(c.phone);
      if (!norm || norm.length < 10) {
        warnings.push({
          id: `dq-contact:${c.id}`,
          warningType: "missing_contact",
          typeMeta: DATA_QUALITY_META.missing_contact,
          severity: "high",
          severityMeta: SEVERITY_META.high,
          basis: "verified",
          title: `اطلاعات تماس ناقص: ${c.name}`,
          detail: "شماره تماس اصلی نامعتبر یا ناقص است.",
          reasons: ["طول شماره تماس نرمال‌سازی‌شده کمتر از حد استاندارد است."],
          suggestedAction: "شماره تماس معتبر مشتری را در پرونده تکمیل کنید.",
          href: `/customers/${c.id}`,
          agentId: c.agentId || null,
        });
      }

      const reqs = Array.isArray(c.requirements) ? c.requirements : [];
      for (const req of reqs) {
        const missing = [];
        if (req.dealType === "sale" && !toNum(req.budgetMax)) missing.push("سقف بودجه");
        if (req.dealType === "rent" && !toNum(req.depositMax) && !toNum(req.monthlyRentMax)) {
          missing.push("ودیعه/اجاره");
        }
        if (!Array.isArray(req.locations) || req.locations.length === 0) {
          missing.push("مناطق مورد نظر");
        }
        if (missing.length > 0) {
          warnings.push({
            id: `dq-req:${req.id}`,
            warningType: "incomplete_requirement",
            typeMeta: DATA_QUALITY_META.incomplete_requirement,
            severity: "low",
            severityMeta: SEVERITY_META.low,
            basis: "missing",
            title: `نیازمندی ناقص: ${c.name}`,
            detail: `موارد ثبت‌نشده: ${missing.join("، ")}`,
            reasons: ["نبود بودجه یا منطقه دقت تطبیق هوشمند را کاهش می‌دهد."],
            suggestedAction: "معیارهای جستجوی مشتری را در تب نمای کلی تکمیل کنید.",
            href: `/customers/${c.id}`,
            agentId: c.agentId || null,
          });
        }
      }

      const roles = Array.isArray(c.roles) ? c.roles : [];
      const hasOnlyInferred = roles.length > 0 && roles.every((r) => r.source === "inferred");
      if (hasOnlyInferred) {
        warnings.push({
          id: `dq-role:${c.id}`,
          warningType: "unconfirmed_role",
          typeMeta: DATA_QUALITY_META.unconfirmed_role,
          severity: "low",
          severityMeta: SEVERITY_META.low,
          basis: "inferred",
          title: `نقش استنباط‌شده بدون تأیید: ${c.name}`,
          detail: "نقش این شخص هنوز به‌صورت دستی تأیید نشده است.",
          reasons: ["این نقش از نوع معامله نیازمندی قبلی استنباط شده است."],
          suggestedAction: "در پرونده شخص نقش را بررسی و در صورت صحت تأیید کنید.",
          href: `/customers/${c.id}`,
          agentId: c.agentId || null,
        });
      }
    }
  }

  if (canViewProperties) {
    for (const p of properties) {
      if (p.status === "archived") continue;
      const missing = [];
      if (p.dealType === "sale" && !toNum(p.price)) missing.push("قیمت فروش");
      if (p.dealType === "rent" && !toNum(p.deposit) && !toNum(p.monthlyRent)) {
        missing.push("ودیعه/اجاره");
      }
      if (!toNum(p.area)) missing.push("متراژ");
      if (!p.district) missing.push("محله");
      if ((p.imageCount ?? (p.images?.length || 0)) === 0) missing.push("تصویر");

      if (missing.length > 0) {
        warnings.push({
          id: `dq-prop:${p.id}`,
          warningType: "missing_property_data",
          typeMeta: DATA_QUALITY_META.missing_property_data,
          severity: missing.includes("قیمت فروش") || missing.includes("متراژ") ? "high" : "medium",
          severityMeta:
            SEVERITY_META[missing.includes("قیمت فروش") || missing.includes("متراژ") ? "high" : "medium"],
          basis: "missing",
          title: `نقص اطلاعات ملک: ${p.title}`,
          detail: `موارد ناقص: ${missing.join("، ")}`,
          reasons: ["تکمیل نبودن فیلدهای اصلی مانع تطبیق دقیق و نمایش حرفه‌ای می‌شود."],
          suggestedAction: "فایل را ویرایش و موارد ناقص را تکمیل کنید.",
          href: `/properties/${p.id}/edit`,
          agentId: p.agentId || null,
        });
      }

      if (!p.agentId && p.status === "active") {
        warnings.push({
          id: `dq-prop-agent:${p.id}`,
          warningType: "missing_property_agent",
          typeMeta: DATA_QUALITY_META.missing_property_agent,
          severity: "medium",
          severityMeta: SEVERITY_META.medium,
          basis: "missing",
          title: `ملک بدون مشاور مسئول: ${p.title}`,
          detail: "مشاور مسئولی برای این فایل فعال تعیین نشده است.",
          reasons: ["فایل فعال بدون مشاور مشخص ممکن است بدون پیگیری باقی بماند."],
          suggestedAction: "یک مشاور فعال را به این فایل تخصیص دهید.",
          href: `/properties/${p.id}/edit`,
          agentId: null,
        });
      }

      if (
        canViewOwners &&
        activeRelationshipPropertyIds &&
        p.status === "active" &&
        !activeRelationshipPropertyIds.has(p.id)
      ) {
        warnings.push({
          id: `dq-prop-owner:${p.id}`,
          warningType: "missing_property_owner",
          typeMeta: DATA_QUALITY_META.missing_property_owner,
          severity: "medium",
          severityMeta: SEVERITY_META.medium,
          basis: "missing",
          title: `ملک بدون مالک/سپرده‌گذار ثبت‌شده: ${p.title}`,
          detail: "هیچ ارتباط مالکیت یا سپرده‌گذاری فعالی برای این فایل ثبت نشده است.",
          reasons: ["برای شفافیت حقوقی، مالک قانونی و سپرده‌گذار باید مستقل از مشاور ثبت شوند."],
          suggestedAction: "در صفحه ملک، بخش مالکان و سپرده‌گذاری را تکمیل کنید.",
          href: `/properties/${p.id}`,
          agentId: p.agentId || null,
        });
      }
    }
  }

  return warnings.sort((a, b) => (b.severityMeta.rank || 0) - (a.severityMeta.rank || 0));
}
