import type { Position } from "@prisma/client";
import { addDays, addMonths, formatDayShort, monthKeyOf, monthName, weekdayName } from "./dates";
import { POSITION_LABELS } from "./positions";

/** Reminders go out 2 days before a programme (Friday for Sunday), optionally also the day before. */
export function reminderDates(today: string, dayBefore: boolean): string[] {
  return dayBefore ? [addDays(today, 1), addDays(today, 2)] : [addDays(today, 2)];
}

/** Admins are alerted 3 days before a programme that still has empty positions (Thursday for Sunday). */
export function adminAlertDate(today: string): string {
  return addDays(today, 3);
}

/**
 * Which months members should be warned about today: the current month on the 3rd, 10th and 17th;
 * the next month on the 20th and 27th, but only if it is already open for sign-ups.
 */
export function warningMonths(today: string, openedMonth: string | null): string[] {
  const day = Number(today.slice(8, 10));
  const next = addMonths(monthKeyOf(today), 1);
  if ([3, 10, 17].includes(day)) return [monthKeyOf(today)];
  if ([20, 27].includes(day) && openedMonth === next) return [next];
  return [];
}

export function reminderMessage(name: string, date: string, items: { time: string; position: Position }[]): string {
  const list = [...items]
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((i) => `${i.time} ${POSITION_LABELS[i.position]}`)
    .join(", ");
  return `Salut ${firstName(name)}! Esti programat ${weekdayName(date)} ${formatDayShort(date)}: ${list}. Multumim!`;
}

export function warningMessage(name: string, taken: number, required: number, monthKey: string, url: string): string {
  return `Atentie ${firstName(name)}: ai ${taken}/${required} ture obligatorii in ${monthName(monthKey)}. Te rugam sa te inscrii: ${url}`;
}

export function adminAlertMessage(date: string, empty: number, url: string): string {
  return `Geneza Live: ${weekdayName(date)} ${formatDayShort(date)} mai sunt ${empty} pozitii libere. Completeaza programul: ${url}`;
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0];
}
