import { db } from "./db";
import { parseTemplate, type TemplateSlot } from "./template";

/** Month ("YYYY-MM") → shown to members or not. Months not listed follow the default (see isMonthVisible). */
export type MonthVisibility = Record<string, boolean>;

export interface AppSettings {
  smsEnabled: boolean;
  /** Extra reminder the day before, besides the one two days before */
  reminderDayBefore: boolean;
  /** Months the admin explicitly showed or hid */
  monthVisibility: MonthVisibility;
  /** Weekly programmes used when a new month is generated */
  template: TemplateSlot[];
  /** Members must vary their positions: camera rotation and the Live/camera split */
  positionRotation: boolean;
  /** Members can't sign up for more than the monthly maximum of shifts */
  monthLimit: boolean;
}

export type BooleanSetting = "smsEnabled" | "reminderDayBefore" | SignUpRule;
export type SignUpRule = "positionRotation" | "monthLimit";

// Legacy "openedMonth": November 2026 was opened early at launch (October was almost over).
// It still counts as shown unless the admin switched that month explicitly.
// SMS notifications are off until an admin turns them on.
const DEFAULTS: Record<string, string> = { smsEnabled: "0", reminderDayBefore: "0", positionRotation: "1", monthLimit: "1", openedMonth: "2026-11" };

function parseVisibility(json: string | undefined, legacyOpened: string): MonthVisibility {
  let map: MonthVisibility = {};
  try {
    map = json ? (JSON.parse(json) as MonthVisibility) : {};
  } catch {
    map = {};
  }
  if (legacyOpened && !(legacyOpened in map)) map[legacyOpened] = true;
  return map;
}

export async function getSettings(): Promise<AppSettings> {
  const rows = await db.setting.findMany();
  const map = { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
  return {
    smsEnabled: map.smsEnabled === "1",
    reminderDayBefore: map.reminderDayBefore === "1",
    monthVisibility: parseVisibility(map.monthVisibility, map.openedMonth),
    template: parseTemplate(map.template),
    positionRotation: map.positionRotation === "1",
    monthLimit: map.monthLimit === "1",
  };
}

async function save(key: string, value: string): Promise<void> {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export async function setSetting(key: BooleanSetting, value: boolean): Promise<void> {
  await save(key, value ? "1" : "0");
}

export async function setMonthVisible(monthKey: string, visible: boolean): Promise<void> {
  const { monthVisibility } = await getSettings();
  await save("monthVisibility", JSON.stringify({ ...monthVisibility, [monthKey]: visible }));
}

export async function setTemplate(template: TemplateSlot[]): Promise<void> {
  await save("template", JSON.stringify(template));
}
