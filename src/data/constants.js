export const PROPERTY_STATUS_META = {
  active: { label: "فعال", tone: "success" },
  reserved: { label: "رزرو", tone: "warning" },
  sold: { label: "فروخته‌شده", tone: "navy" },
  rented: { label: "اجاره داده‌شده", tone: "info" },
  draft: { label: "پیش‌نویس", tone: "neutral" },
  archived: { label: "بایگانی", tone: "neutral" },
};

export const PROPERTY_STATUS_OPTIONS = Object.entries(PROPERTY_STATUS_META).map(
  ([value, meta]) => ({ value, ...meta }),
);

export const DEAL_TYPES = {
  sale: "فروش",
  rent: "رهن و اجاره",
};

export const DEAL_TYPE_OPTIONS = Object.entries(DEAL_TYPES).map(([value, label]) => ({
  value,
  label,
}));

export const PROPERTY_TYPES = {
  apartment: "آپارتمان",
  villa: "ویلا",
  land: "زمین",
  office: "اداری",
  shop: "مغازه",
};

export const PROPERTY_TYPE_OPTIONS = Object.entries(PROPERTY_TYPES).map(([value, label]) => ({
  value,
  label,
}));

export const CUSTOMER_STATUS_META = {
  active: { label: "فعال", tone: "success" },
  negotiating: { label: "در مذاکره", tone: "warning" },
  lead: { label: "سرنخ جدید", tone: "info" },
  closed: { label: "بسته‌شده", tone: "neutral" },
};

export const CUSTOMER_STATUS_OPTIONS = Object.entries(CUSTOMER_STATUS_META).map(
  ([value, meta]) => ({ value, ...meta }),
);

export const CUSTOMER_PRIORITY_META = {
  high: { label: "فوری", tone: "danger" },
  medium: { label: "متوسط", tone: "warning" },
  low: { label: "کم", tone: "neutral" },
};

export const CUSTOMER_PRIORITY_OPTIONS = Object.entries(CUSTOMER_PRIORITY_META).map(
  ([value, meta]) => ({ value, ...meta }),
);

export const FOLLOWUP_STATUS_META = {
  pending: { label: "در انتظار", tone: "warning" },
  done: { label: "انجام‌شده", tone: "success" },
};

export const FOLLOWUP_TYPE_META = {
  call: { label: "تماس تلفنی", tone: "info" },
  visit: { label: "بازدید", tone: "navy" },
  message: { label: "پیام", tone: "success" },
  meeting: { label: "جلسه", tone: "warning" },
};

export const FOLLOWUP_TYPE_OPTIONS = Object.entries(FOLLOWUP_TYPE_META).map(
  ([value, meta]) => ({ value, ...meta }),
);

export const INTERACTION_TYPE_META = {
  call: { label: "تماس تلفنی", tone: "info" },
  visit: { label: "بازدید", tone: "navy" },
  message: { label: "پیام", tone: "success" },
  meeting: { label: "جلسه", tone: "warning" },
  proposal: { label: "پیشنهاد ملک", tone: "warning" },
  note: { label: "یادداشت", tone: "neutral" },
};

export const TEAM_ROLE_META = {
  owner: { label: "مالک", tone: "navy" },
  manager: { label: "مدیر", tone: "warning" },
  agent: { label: "مشاور", tone: "success" },
};

export const TEAM_ROLE_OPTIONS = Object.entries(TEAM_ROLE_META).map(([value, meta]) => ({
  value,
  ...meta,
}));

export const TEAM_MEMBER_STATUS_META = {
  active: { label: "فعال", tone: "success" },
  invited: { label: "در انتظار پذیرش", tone: "warning" },
  suspended: { label: "معلق", tone: "neutral" },
};

export const DISTRICTS = [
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
];

export const AMENITY_OPTIONS = [
  "آسانسور",
  "انباری",
  "بالکن",
  "استخر",
  "سونا",
  "جکوزی",
  "روف‌گاردن",
  "سیستم هوشمند",
  "لابی مجزا",
  "کفپوش چوبی",
  "کابینت ام‌دی‌اف",
];

export const CUSTOMER_SOURCES = [
  "ثبت دستی",
  "معرفی آشنا",
  "مشتری قبلی",
  "اینستاگرام",
  "دیوار",
  "تماس ورودی",
];

export const IMAGE_LIBRARY = [
  { src: "/images/property-2.jpg", label: "نمای ساختمان" },
  { src: "/images/property-11.jpg", label: "نشیمن" },
  { src: "/images/property-3.jpg", label: "آشپزخانه و نشیمن" },
  { src: "/images/property-8.jpg", label: "نشیمن روشن" },
  { src: "/images/property-12.jpg", label: "نشیمن اصلی" },
  { src: "/images/property-9.jpg", label: "فضای پذیرایی" },
  { src: "/images/property-1.jpg", label: "ویلا" },
  { src: "/images/property-6.jpg", label: "حیاط و استخر" },
];

export const VILLA_OR_APARTMENT_TYPES = ["apartment", "villa"];
