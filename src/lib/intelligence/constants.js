export const INTELLIGENCE_CONFIG = {
  defaultPeriodDays: 30,
  allowedPeriodDays: [7, 14, 30, 60, 90],
  defaultLimit: 25,
  maxLimit: 50,

  // Scoring caps / thresholds for Priority Customers
  priorityWeights: {
    recentLikedVisit: 30,
    recentHighInterestVisit: 25,
    recentConsideringVisit: 12,
    activeRequirement: 10,
    strongPropertyMatch: 20, // >= 75
    goodPropertyMatch: 10, // >= 60 and < 75
    recentMeaningfulInteraction: 12,
    overdueFollowUp: 18,
    todayFollowUp: 10,
    noContactHighDays: 15, // >= 14 days
    noContactMediumDays: 8, // >= 7 days
    recordedHighPriority: 8,
  },

  priorityThresholds: {
    critical: 70,
    high: 45,
    medium: 20,
  },

  // Strict matching weights (only specified criteria enter the denominator!)
  matchWeights: {
    dealType: 15,
    propertyType: 15,
    budget: 25,
    location: 20,
    area: 10,
    bedrooms: 10,
    amenities: 5,
  },

  matchThresholds: {
    excellent: 85,
    strong: 75,
    good: 60,
    minimumForSuggestion: 55,
    minSpecifiedCriteria: 2,
  },

  // Time & staleness thresholds (in days)
  thresholds: {
    recentInteractionDays: 14,
    noContactMediumDays: 7,
    noContactHighDays: 14,
    approachingFollowUpDays: 3,
    staleListingDays: 30,
    veryStaleListingDays: 60,
    staleUpdateDays: 21,
    inactiveOpportunityDays: 7,
    pendingTransactionDays: 5,
    hotPropertyMinMatches: 2,
    minDescriptionLength: 20,
  },

  // Query ceilings (server-side, scoped)
  queryLimits: {
    customers: 120,
    properties: 150,
    visits: 150,
    transactions: 100,
    followups: 200,
    interactions: 250,
    relationships: 200,
  },
};

export const SEVERITY_META = {
  critical: { label: "بحرانی", tone: "danger", rank: 4 },
  high: { label: "بالا", tone: "warning", rank: 3 },
  medium: { label: "متوسط", tone: "info", rank: 2 },
  low: { label: "کم", tone: "neutral", rank: 1 },
  insufficient: { label: "اطلاعات ناکافی", tone: "neutral", rank: 0 },
};

export const MATCH_LEVEL_META = {
  excellent: { label: "تطابق عالی", tone: "success" },
  strong: { label: "تطابق قوی", tone: "info" },
  good: { label: "تطابق مناسب", tone: "navy" },
  weak: { label: "تطابق محدود", tone: "neutral" },
  insufficient: { label: "اطلاعات کافی نیست", tone: "neutral" },
};

export const FOLLOWUP_ALERT_META = {
  overdue: { label: "عقب‌افتاده", tone: "danger" },
  due_today: { label: "سررسید امروز", tone: "warning" },
  approaching: { label: "نزدیک به سررسید", tone: "info" },
  no_recent_contact: { label: "بدون تماس اخیر", tone: "warning" },
  important_no_followup: { label: "فرصت مهم بدون پیگیری", tone: "danger" },
};

export const OPPORTUNITY_TYPE_META = {
  visited_no_followup: { label: "بازدید بدون پیگیری", tone: "danger" },
  strong_match_uncontacted: { label: "تطابق قوی بدون تماس", tone: "warning" },
  interested_inactive: { label: "علاقه‌مندی راکد", tone: "warning" },
  hot_property_multi_demand: { label: "ملک پرمتقاضی", tone: "success" },
  pending_transaction_attention: { label: "معامله در جریان نیازمند بررسی", tone: "info" },
};

export const DATA_QUALITY_META = {
  duplicate_phone: { label: "شماره تماس تکراری", tone: "danger" },
  missing_contact: { label: "اطلاعات تماس ناقص", tone: "danger" },
  missing_property_data: { label: "نقص اطلاعات ملک", tone: "warning" },
  missing_property_owner: { label: "ملک بدون مالک/سپرده‌گذار", tone: "warning" },
  missing_property_agent: { label: "ملک بدون مشاور مسئول", tone: "info" },
  incomplete_requirement: { label: "نیازمندی ناقص مشتری", tone: "info" },
  unconfirmed_role: { label: "نقش نیازمند تأیید دستی", tone: "neutral" },
};

export const BASIS_META = {
  verified: { label: "داده ثبت‌شده", tone: "navy" },
  inferred: { label: "استنباط قانون‌محور", tone: "warning" },
  missing: { label: "اطلاعات ناقص", tone: "neutral" },
};

export const INSUFFICIENT_DATA_MESSAGE = "اطلاعات کافی برای تحلیل وجود ندارد";
