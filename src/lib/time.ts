import type { ISODate } from '../data/types';

/** 90 → "1:30", 0 → "0:00" */
export function formatMinutes(total: number): string {
  // Floor like a clock (1:29:59 shows 1:29); the epsilon absorbs float sums like 89.9999999.
  const m = Math.max(0, Math.floor(total + 1e-6));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * Time that is about to be lost (dialogs): under a minute shows the seconds like the running timer
 * ("0:00:12"), because "0:00" would read as nothing. The grid and totals keep whole minutes.
 */
export function formatMinutesOrSeconds(total: number): string {
  return total > 0 && total < 1 ? formatElapsed(Math.round(total * 60)) : formatMinutes(total);
}

/** Elapsed seconds → "1:25:18" (running timer) */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export type ParsedDuration =
  | { ok: true; minutes: number; ambiguous?: { decimal: number; hoursMinutes: number } }
  | { ok: false };

/**
 * "1:30" → 90 · "1.5" / "1,5" → 90 (decimal hours) · "2" → 120.
 * A value like "3,4" is read as decimal hours (3:24), but is flagged:
 * the import review may offer "3:40" instead when every decimal in the file is ≤ .59 (see plan).
 */
export function parseDuration(input: string): ParsedDuration {
  const v = input.trim();
  let match = v.match(/^(\d{1,3}):([0-5]\d)$/);
  if (match) return { ok: true, minutes: Number(match[1]) * 60 + Number(match[2]) };
  match = v.match(/^(\d{1,3})(?:[.,](\d{1,2}))?$/);
  if (!match) return { ok: false };
  const hours = Number(match[1]);
  const frac = match[2];
  if (!frac) return { ok: true, minutes: hours * 60 };
  const decimal = Math.round((hours + Number(`0.${frac}`)) * 60);
  const asMinutes = Number(frac.padEnd(2, '0'));
  const hoursMinutes = asMinutes <= 59 ? hours * 60 + asMinutes : null;
  return hoursMinutes === null || hoursMinutes === decimal
    ? { ok: true, minutes: decimal }
    : { ok: true, minutes: decimal, ambiguous: { decimal, hoursMinutes } };
}

/**
 * Typed into a week cell (Figma Input Type=Time): "2:30", "230" → 2:30, "2" → 2:00, "2h30", "2h",
 * "90m", "45" → 0:45 (two digits above 24 are minutes).
 * A comma or dot means hours and minutes, like Olha's Figma grid: "5,2" / "5.2" / "5:2" → 5:20,
 * "5,05" → 5:05 (not decimal hours — testers typed 5,2 meaning 5:20 and got 5:12).
 * Empty means 0:00 (clears the cell). Returns null when it can't be read.
 */
export function parseCellTime(input: string): number | null {
  const v = input.trim().toLowerCase().replace(/\s+/g, '');
  if (v === '') return 0;
  let m = v.match(/^(\d{1,2})[:.,]([0-5]\d)$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  // One digit after the separator is tens of minutes: 5:2 = 5:20 (as typed, before the second digit)
  m = v.match(/^(\d{1,2})[:.,]([0-5])$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]) * 10;
  m = v.match(/^(\d{1,2})[hг](?:([0-5]?\d)(?:m|хв)?)?$/);
  if (m) return Number(m[1]) * 60 + Number(m[2] ?? 0);
  m = v.match(/^(\d{1,4})(?:m|хв)$/);
  if (m) return Number(m[1]);
  // 1–2 digits: hours up to 24 ("2" = 2:00); above that it can only mean minutes ("45" = 0:45)
  m = v.match(/^(\d{1,2})$/);
  if (m) return Number(m[1]) <= 24 ? Number(m[1]) * 60 : Number(m[1]);
  m = v.match(/^(\d{3,4})$/);
  if (m) { const mm = Number(v.slice(-2)); return mm <= 59 ? Number(v.slice(0, -2)) * 60 + mm : null; }
  return null;
}

/**
 * While typing: "230" → "2:30", "1234" → "12:34" (digits only); a comma or dot after the hours
 * turns into a colon right away ("5," → "5:"), so people see how the time is read.
 */
export function autoColon(input: string): string {
  const v = input.replace(/^(\d{1,2})[.,]/, '$1:');
  // Keep typing after the colon appeared: "2:357" → "23:57"
  const shifted = v.match(/^(\d{1,2}):(\d{3})$/);
  const digits = shifted ? shifted[1] + shifted[2] : v;
  return /^\d{3,4}$/.test(digits) ? `${digits.slice(0, -2)}:${digits.slice(-2)}` : v;
}

/** Local calendar day as "YYYY-MM-DD" (not UTC — a late-evening session belongs to today). */
export function toISODate(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Weeks start on Monday. */
export function mondayOf(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const shift = (r.getDay() + 6) % 7; // Mon=0 … Sun=6
  r.setDate(r.getDate() - shift);
  return r;
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export function weekDays(monday: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/**
 * A week belongs to the month of its Thursday — the month that has most of its days (as in ISO 8601):
 * Nov 30 – Dec 6, 2026 is December's week 1, not November's week 5.
 */
export function weekMonthDay(monday: Date): Date {
  return addDays(monday, 3);
}

/** Week number inside its month (see weekMonthDay): Nov 9–15, 2026 → 2; Nov 30 – Dec 6 → 1 */
export function weekOfMonth(monday: Date): number {
  return Math.ceil(weekMonthDay(monday).getDate() / 7);
}
