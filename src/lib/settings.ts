import { db } from "./db";
import { parseTemplate, type TemplateSlot } from "./template";

export interface AppSettings {
  smsEnabled: boolean;
  /** Extra reminder the day before, besides the one two days before */
  reminderDayBefore: boolean;
  /** Next month opened early for members ("YYYY-MM"), if any */
  openedMonth: string | null;
  /** Weekly programmes used when a new month is generated */
  template: TemplateSlot[];
}

export type BooleanSetting = "smsEnabled" | "reminderDayBefore";

// November 2026 is opened early because October is almost over at launch.
// SMS notifications are off until an admin turns them on (Notificări SMS page).
const DEFAULTS: Record<string, string> = { smsEnabled: "0", reminderDayBefore: "0", openedMonth: "2026-11" };

export async function getSettings(): Promise<AppSettings> {
  const rows = await db.setting.findMany();
  const map = { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
  return {
    smsEnabled: map.smsEnabled === "1",
    reminderDayBefore: map.reminderDayBefore === "1",
    openedMonth: map.openedMonth || null,
    template: parseTemplate(map.template),
  };
}

async function save(key: string, value: string): Promise<void> {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export async function setSetting(key: BooleanSetting, value: boolean): Promise<void> {
  await save(key, value ? "1" : "0");
}

export async function setOpenedMonth(monthKey: string | null): Promise<void> {
  await save("openedMonth", monthKey ?? "");
}

export async function setTemplate(template: TemplateSlot[]): Promise<void> {
  await save("template", JSON.stringify(template));
}
