import { normalizeDigits } from "./format";

export function getPublicPropertyUrl(propertyId) {
  if (typeof window === "undefined") return `/p/${propertyId}`;
  return `${window.location.origin}/p/${propertyId}`;
}

export async function copyText(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the legacy path below.
    }
  }

  if (typeof document === "undefined") return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  document.body.removeChild(textarea);
  return copied;
}

export async function sharePropertyLink(property) {
  const url = getPublicPropertyUrl(property.id);
  const title = property.title || "معرفی ملک";

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title,
        text: `${title} | معرفی حرفه‌ای ملک در ملک‌فلو`,
        url,
      });
      return { status: "shared", url };
    } catch (error) {
      if (error?.name === "AbortError") {
        return { status: "cancelled", url };
      }
    }
  }

  const copied = await copyText(url);
  return { status: copied ? "copied" : "failed", url };
}

export function toWhatsAppPhone(phone) {
  let digits = normalizeDigits(phone).replace(/\D/g, "");
  if (digits.startsWith("0098")) digits = digits.slice(4);
  else if (digits.startsWith("+98")) digits = digits.slice(1);
  else if (digits.startsWith("98")) digits = digits;
  else if (digits.startsWith("0")) digits = `98${digits.slice(1)}`;
  else if (digits.length === 10) digits = `98${digits}`;
  return digits;
}

export function buildWhatsAppUrl(phone, message) {
  return `https://wa.me/${toWhatsAppPhone(phone)}?text=${encodeURIComponent(message)}`;
}
