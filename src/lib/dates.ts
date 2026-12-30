/** Dates are handled as plain "YYYY-MM-DD" strings in Indian Standard Time. */

const DAY = 86_400_000;
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function toUTC(d: string) {
  return Date.parse(`${d}T00:00:00Z`);
}

export function addDays(d: string, n: number): string {
  return new Date(toUTC(d) + n * DAY).toISOString().slice(0, 10);
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((toUTC(checkOut) - toUTC(checkIn)) / DAY);
}

/** Every night of a stay: checkIn .. checkOut-1. */
export function eachNight(checkIn: string, checkOut: string): string[] {
  const out: string[] = [];
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) out.push(d);
  return out;
}

export function isValidDate(d: string): boolean {
  return ISO_DATE.test(d) && !Number.isNaN(toUTC(d)) && new Date(toUTC(d)).toISOString().startsWith(d);
}

export function formatDate(d: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat("en-IN", { ...opts, timeZone: "UTC" }).format(new Date(toUTC(d)));
}

export function formatINR(n: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
}

export function nightsLabel(n: number) {
  return `${n} night${n === 1 ? "" : "s"}`;
}
