import { addDays, monthKeyOf, weekday } from "./dates";

/** A recurring programme: weekday (0 = Sunday … 6 = Saturday) and time "HH:MM". */
export interface TemplateSlot {
  weekday: number;
  time: string;
}

export const DEFAULT_TEMPLATE: TemplateSlot[] = [
  { weekday: 0, time: "10:00" },
  { weekday: 0, time: "17:00" },
];

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Accepts "9:30" or "09:30"; returns "09:30" or null. */
export function normalizeTime(input: string): string | null {
  const t = input.trim().replace(".", ":");
  const padded = /^\d:\d\d$/.test(t) ? `0${t}` : t;
  return TIME_RE.test(padded) ? padded : null;
}

/** Parses "10:00, 17:00" into sorted unique times; returns null if any entry is invalid. */
export function parseTimes(input: string): string[] | null {
  const parts = input.split(/[,;\s]+/).filter(Boolean);
  const times = parts.map(normalizeTime);
  if (times.some((t) => t === null)) return null;
  return [...new Set(times as string[])].sort();
}

export function parseTemplate(json: string | undefined): TemplateSlot[] {
  if (!json) return DEFAULT_TEMPLATE;
  try {
    const value = JSON.parse(json) as TemplateSlot[];
    return value.filter((s) => Number.isInteger(s.weekday) && s.weekday >= 0 && s.weekday <= 6 && TIME_RE.test(s.time));
  } catch {
    return DEFAULT_TEMPLATE;
  }
}

/** All (date, time) programmes the template produces in a month. */
export function templateServices(monthKey: string, template: TemplateSlot[]): { date: string; time: string }[] {
  const result: { date: string; time: string }[] = [];
  for (let key = `${monthKey}-01`; monthKeyOf(key) === monthKey; key = addDays(key, 1)) {
    for (const slot of template) if (slot.weekday === weekday(key)) result.push({ date: key, time: slot.time });
  }
  return result.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}
