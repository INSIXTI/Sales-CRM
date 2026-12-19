import { parsePhoneNumberFromString } from "libphonenumber-js";

export interface ParsedPhone {
  raw: string;
  e164: string | null;
  error?: string;
}

/**
 * Splits a cell such as "8700261958/9711025384" or "98114 44697, +65 86217069" into numbers
 * and converts each to E.164. Numbers without a country code are read as Indian.
 */
export function parsePhones(input: string | null | undefined): ParsedPhone[] {
  if (!input) return [];
  return input
    .split(/[\/,;|\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(parsePhone);
}

export function parsePhone(raw: string): ParsedPhone {
  const cleaned = raw.replace(/[^\d+]/g, "");
  if (!cleaned) return { raw, e164: null, error: "No digits" };
  // "91 22425 29931" style: 12 digits starting with 91 and no plus.
  const candidate = /^91\d{10}$/.test(cleaned) ? "+" + cleaned : cleaned;
  const parsed = parsePhoneNumberFromString(candidate, "IN");
  if (!parsed || !parsed.isValid()) {
    return { raw, e164: null, error: `"${raw}" is not a valid phone number` };
  }
  return { raw, e164: parsed.number };
}

export function formatPhone(e164: string): string {
  const parsed = parsePhoneNumberFromString(e164);
  if (!parsed) return e164;
  return parsed.country === "IN" ? parsed.formatNational().replace(/^0/, "") : parsed.formatInternational();
}

/** Digits for wa.me / tel: links. */
export const phoneDigits = (e164: string) => e164.replace(/^\+/, "");
