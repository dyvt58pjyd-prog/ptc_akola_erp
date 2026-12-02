/** Date and label helpers shared by server components and actions. */

export function istToday(): Date {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  return new Date(`${ist.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

/** Parses an `yyyy-mm-dd` input value into a UTC business date. */
export function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function toDateInput(value: Date | null | undefined): string {
  return value ? value.toISOString().slice(0, 10) : "";
}

/**
 * Parses a `datetime-local` value as Indian Standard Time, whatever the browser's
 * own timezone is. Gate passes are timed to the centre's clock, not the device's.
 */
export function parseDateTimeIST(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}:00+05:30`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Formats a date as the IST wall-clock value a `datetime-local` input expects. */
export function toDateTimeInputIST(value: Date | null | undefined): string {
  if (!value) return "";
  const ist = new Date(value.getTime() + 5.5 * 3600 * 1000);
  return ist.toISOString().slice(0, 16);
}

export function formatDate(value: Date | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata" }).format(value);
}

export function formatDateTime(value: Date | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

export function formatINR(paise: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    Math.round(paise / 100)
  );
}

export function daysUntil(value: Date | null | undefined): number | null {
  if (!value) return null;
  return Math.ceil((value.getTime() - Date.now()) / 86_400_000);
}

export function daysBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
}

export function eachDay(from: Date, to: Date): Date[] {
  const days: Date[] = [];
  const cursor = new Date(from);
  while (cursor <= to) {
    days.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

export function stockBalance(entries: { type: string; quantity: number }[]): number {
  return entries.reduce((total, entry) => {
    if (entry.type === "IN") return total + entry.quantity;
    if (entry.type === "OUT") return total - entry.quantity;
    return total + entry.quantity;
  }, 0);
}

export function initials(name: string): string {
  return name
    .replace(/[^A-Za-z\u0900-\u097F ]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
