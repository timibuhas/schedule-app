import { Prisma, type Position, type SmsType, type User } from "@prisma/client";
import { db } from "./db";
import { fromDayKey, todayKey } from "./dates";
import { adminAlertDate, adminAlertMessage, reminderDates, reminderMessage, warningMessage, warningMonths } from "./notify-rules";
import { POSITIONS } from "./positions";
import { getMonthData } from "./schedule";
import { getSettings } from "./settings";
import { getSmsProvider } from "./sms";

export interface PlannedSms {
  type: SmsType;
  userId: string | null;
  name: string;
  phone: string;
  message: string;
  dedupeKey: string | null;
}

export interface SentSms extends PlannedSms {
  status: "trimis" | "eșuat" | "duplicat" | "simulare";
  response?: string;
}

function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/**
 * Sends one SMS and logs it. The log row is reserved first (unique dedupeKey),
 * so concurrent or repeated cron runs never send the same message twice.
 */
export async function sendSms(sms: PlannedSms): Promise<SentSms> {
  let logId: string;
  try {
    const log = await db.smsLog.create({
      data: { userId: sms.userId, phone: sms.phone, type: sms.type, dedupeKey: sms.dedupeKey, message: sms.message, ok: false },
    });
    logId = log.id;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { ...sms, status: "duplicat" };
    throw err;
  }
  const result = await getSmsProvider().send(sms.phone, sms.message);
  await db.smsLog.update({ where: { id: logId }, data: { ok: result.ok, response: result.response } });
  return { ...sms, status: result.ok ? "trimis" : "eșuat", response: result.response };
}

/** Decides which SMS the daily job should send for the given day (Europe/Bucharest). */
export async function planDaily(today: string): Promise<PlannedSms[]> {
  const settings = await getSettings();
  const planned: PlannedSms[] = [];

  for (const date of reminderDates(today, settings.reminderDayBefore)) {
    const services = await db.service.findMany({
      where: { date: fromDayKey(date) },
      include: { assignments: { include: { user: true } } },
    });
    const byUser = new Map<string, { user: User; items: { time: string; position: Position }[] }>();
    for (const s of services) {
      for (const a of s.assignments) {
        if (a.user.status !== "ACTIVE") continue;
        const entry = byUser.get(a.userId) ?? { user: a.user, items: [] };
        entry.items.push({ time: s.time, position: a.position });
        byUser.set(a.userId, entry);
      }
    }
    for (const { user, items } of byUser.values()) {
      planned.push({
        type: "REMINDER",
        userId: user.id,
        name: user.name,
        phone: user.phone,
        message: reminderMessage(user.name, date, items),
        dedupeKey: `REMINDER:${date}:${today}:${user.id}`,
      });
    }
  }

  const alertDate = adminAlertDate(today);
  const alertServices = await db.service.findMany({
    where: { date: fromDayKey(alertDate) },
    include: { _count: { select: { assignments: true } } },
  });
  const empty = alertServices.reduce((sum, s) => sum + (POSITIONS.length - s._count.assignments), 0);
  if (empty > 0) {
    const admins = await db.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" } });
    for (const admin of admins) {
      planned.push({
        type: "ADMIN_ALERT",
        userId: admin.id,
        name: admin.name,
        phone: admin.phone,
        message: adminAlertMessage(alertDate, empty, `${appUrl()}/admin/program?luna=${alertDate.slice(0, 7)}`),
        dedupeKey: `ADMIN_ALERT:${alertDate}:${admin.id}`,
      });
    }
  }

  for (const month of warningMonths(today, settings.openedMonth)) planned.push(...(await planWarnings(month, today)));

  return planned;
}

/** Members (not admins) below the mandatory minimum for the month. */
export async function planWarnings(month: string, today: string): Promise<PlannedSms[]> {
  const data = await getMonthData(month);
  if (data.quota.min === 0) return [];
  const users = await db.user.findMany({ where: { status: "ACTIVE", role: "MEMBER" } });
  return users
    .filter((u) => (data.counts[u.id]?.total ?? 0) < data.quota.min)
    .map((u) => ({
      type: "WARNING" as const,
      userId: u.id,
      name: u.name,
      phone: u.phone,
      message: warningMessage(u.name, data.counts[u.id]?.total ?? 0, data.quota.min, month, `${appUrl()}/app?luna=${month}`),
      dedupeKey: `WARNING:${month}:${today}:${u.id}`,
    }));
}

export async function sendAll(planned: PlannedSms[], dryRun: boolean): Promise<SentSms[]> {
  if (dryRun) return planned.map((p) => ({ ...p, status: "simulare" }));
  const results: SentSms[] = [];
  for (const p of planned) results.push(await sendSms(p));
  return results;
}

export async function runDaily(opts: { today?: string; dryRun?: boolean } = {}): Promise<{ today: string; smsEnabled: boolean; results: SentSms[] }> {
  const today = opts.today ?? todayKey();
  const { smsEnabled } = await getSettings();
  const planned = await planDaily(today);
  const dryRun = opts.dryRun || !smsEnabled;
  return { today, smsEnabled, results: await sendAll(planned, dryRun) };
}

export async function notifyAdminsNewMember(name: string, phone: string): Promise<void> {
  const { smsEnabled } = await getSettings();
  if (!smsEnabled) return;
  const admins = await db.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" } });
  for (const admin of admins) {
    await sendSms({
      type: "NEW_MEMBER",
      userId: admin.id,
      name: admin.name,
      phone: admin.phone,
      message: `Geneza Live - membru nou in asteptare: ${name} (${phone}). Aproba-l aici: ${appUrl()}/admin/membri`,
      dedupeKey: `NEW_MEMBER:${phone}:${admin.id}`,
    });
  }
}
