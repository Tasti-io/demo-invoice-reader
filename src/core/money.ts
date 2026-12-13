/**
 * Money is integer cents from the moment it leaves the page's text. Printed strings
 * become cents here and nowhere else.
 */

/** Printed money to integer cents. Handles '1,284.55', '$12.40', '(3.50)' and '3.50-' credits. */
export function toCents(printed: string | number | null | undefined): number | null {
  if (printed == null) return null;
  const s = String(printed).trim();
  const negative = /^\(.*\)$/.test(s) || s.startsWith("-") || /-$/.test(s);
  const digits = s
    .replace(/[()-]/g, "")
    .replace(/[^0-9.,]/g, "")
    .replace(/,/g, "");
  if (!digits) return null;
  const value = Number(digits);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100) * (negative ? -1 : 1);
}

/** Cents to "$1,284.55" (or "-$3.50"). Display only; fractional cents round here. */
export function formatCents(cents: number | null | undefined, locale = "en-CA"): string {
  if (cents == null || !Number.isFinite(cents)) return "";
  const dollars = Math.abs(cents) / 100;
  const body = dollars.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${cents < 0 ? "-" : ""}$${body}`;
}

/** A quantity as printed: whole numbers stay whole, fractions keep up to three places. */
export function formatQuantity(n: number, locale = "en-CA"): string {
  return Number.isInteger(n) ? String(n) : n.toLocaleString(locale, { maximumFractionDigits: 3 });
}
