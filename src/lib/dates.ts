/**
 * All schedule logic works with "day keys" (YYYY-MM-DD) and "month keys" (YYYY-MM)
 * in the Europe/Bucharest calendar. DB @db.Date values are UTC midnight of that day.
 */
export const TZ = "Europe/Bucharest";

const RO_MONTHS = [
  "ianuarie", "februarie", "martie", "aprilie", "mai", "iunie",
  "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie",
];
export const RO_WEEKDAYS = ["duminică", "luni", "marți", "miercuri", "joi", "vineri", "sâmbătă"];

export function todayKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fromDayKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function addDays(key: string, days: number): string {
  const d = fromDayKey(key);
  d.setUTCDate(d.getUTCDate() + days);
  return dayKey(d);
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(key: string): number {
  return fromDayKey(key).getUTCDay();
}

export function monthKeyOf(key: string): string {
  return key.slice(0, 7);
}

export function addMonths(monthKey: string, months: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + months, 1));
  return d.toISOString().slice(0, 7);
}

export function isValidMonthKey(value: string | undefined | null): value is string {
  return !!value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function monthRange(monthKey: string): { start: Date; end: Date } {
  return { start: fromDayKey(`${monthKey}-01`), end: fromDayKey(`${addMonths(monthKey, 1)}-01`) };
}

export function monthName(monthKey: string): string {
  return RO_MONTHS[Number(monthKey.slice(5, 7)) - 1];
}

export function monthLabel(monthKey: string): string {
  const name = monthName(monthKey);
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${monthKey.slice(0, 4)}`;
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "duminică, 2 noiembrie" */
export function formatDayLong(key: string): string {
  return `${RO_WEEKDAYS[weekday(key)]}, ${Number(key.slice(8, 10))} ${monthName(monthKeyOf(key))}`;
}

export function weekdayName(key: string): string {
  return RO_WEEKDAYS[weekday(key)];
}

/** "2.11" -> short form for SMS */
export function formatDayShort(key: string): string {
  return `${Number(key.slice(8, 10))}.${key.slice(5, 7)}`;
}
