const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/**
 * Converts Persian/Arabic digits to ASCII and strips non-digit characters.
 * Normalizes leading +98 / 0098 / 98 mobile prefixes to 09... when applicable.
 */
export function normalizePhoneDigits(raw) {
  if (typeof raw !== "string" && typeof raw !== "number") return "";
  const str = String(raw).trim();
  if (!str) return "";

  let ascii = "";
  for (const ch of str) {
    const pIdx = PERSIAN_DIGITS.indexOf(ch);
    if (pIdx !== -1) {
      ascii += String(pIdx);
      continue;
    }
    const aIdx = ARABIC_DIGITS.indexOf(ch);
    if (aIdx !== -1) {
      ascii += String(aIdx);
      continue;
    }
    if (ch >= "0" && ch <= "9") {
      ascii += ch;
    }
  }

  if (!ascii) return "";
  if (ascii.startsWith("0098") && ascii.length === 14) {
    return `0${ascii.slice(4)}`;
  }
  if (ascii.startsWith("98") && ascii.length === 12 && ascii[2] === "9") {
    return `0${ascii.slice(2)}`;
  }
  return ascii;
}
