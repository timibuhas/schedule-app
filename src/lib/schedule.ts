import type { Position } from "@prisma/client";
import { db } from "./db";
import { dayKey, fromDayKey, monthKeyOf, monthRange, todayKey } from "./dates";
import { POSITIONS } from "./positions";
import { addToCount, computeQuota, emptyCount, type MemberCount, type MonthQuota } from "./quota";
import { getSettings, type MonthVisibility } from "./settings";
import { templateServices } from "./template";

/**
 * Creates a month's programmes from the weekly template, once. After that the admin
 * owns the month: deleted or moved programmes are never regenerated. Past months are left alone.
 */
export async function ensureMonth(monthKey: string): Promise<void> {
  if (monthKey < monthKeyOf(todayKey()) || generatedMonths.has(monthKey)) return;
  if (await db.scheduleMonth.findUnique({ where: { key: monthKey } })) {
    generatedMonths.add(monthKey);
    return;
  }
  const { template } = await getSettings();
  await db.$transaction([
    db.service.createMany({
      data: templateServices(monthKey, template).map((s) => ({ date: fromDayKey(s.date), time: s.time })),
      skipDuplicates: true,
    }),
    db.scheduleMonth.createMany({ data: [{ key: monthKey }], skipDuplicates: true }),
  ]);
  generatedMonths.add(monthKey);
}

/**
 * Months known to be generated, remembered for the life of the server instance: saves a database
 * round trip on almost every page. Safe because a generated month is never "un-generated".
 */
const generatedMonths = new Set<string>();

export interface SlotView {
  position: Position;
  assignment: { id: string; userId: string; userName: string; byAdmin: boolean } | null;
}

export interface ServiceView {
  id: string;
  date: string;
  time: string;
  note: string | null;
  slots: SlotView[];
}

export interface MemberSummary {
  id: string;
  name: string;
  canDirect: boolean;
  count: MemberCount;
}

export interface MonthData {
  monthKey: string;
  services: ServiceView[];
  quota: MonthQuota;
  /** Active members (role MEMBER) — admins never take shifts */
  members: MemberSummary[];
  counts: Record<string, MemberCount>;
}

export async function getMonthData(monthKey: string): Promise<MonthData> {
  await ensureMonth(monthKey);
  const { start, end } = monthRange(monthKey);
  const [services, activeMembers] = await Promise.all([
    db.service.findMany({
      where: { date: { gte: start, lt: end } },
      orderBy: [{ date: "asc" }, { time: "asc" }],
      include: { assignments: { include: { user: { select: { name: true } } } } },
    }),
    db.user.findMany({
      where: { status: "ACTIVE", role: "MEMBER" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, canDirect: true },
    }),
  ]);

  const counts: Record<string, MemberCount> = {};
  const views: ServiceView[] = services.map((s) => {
    for (const a of s.assignments) addToCount((counts[a.userId] ??= emptyCount()), a.position);
    return {
      id: s.id,
      date: dayKey(s.date),
      time: s.time,
      note: s.note,
      slots: POSITIONS.map((position) => {
        const a = s.assignments.find((x) => x.position === position);
        return {
          position,
          assignment: a ? { id: a.id, userId: a.userId, userName: a.user.name, byAdmin: a.byAdmin } : null,
        };
      }),
    };
  });

  return {
    monthKey,
    services: views,
    quota: computeQuota(views.length, activeMembers.length, activeMembers.filter((m) => m.canDirect).length),
    counts,
    members: activeMembers.map((m) => ({ ...m, count: counts[m.id] ?? emptyCount() })),
  };
}

/** Live positions this member could still take: free, not past, and in a programme they aren't already in. */
export function freeLiveSlots(services: ServiceView[], userId: string, today: string = todayKey()): number {
  return services.filter((s) =>
    s.date >= today &&
    s.slots.some((x) => x.position === "DIRECTOR" && !x.assignment) &&
    !s.slots.some((x) => x.assignment?.userId === userId),
  ).length;
}

/** Per-member role counts over a date range. */
export async function getRoleHistory(from: Date, to: Date): Promise<Record<string, MemberCount>> {
  const rows = await db.assignment.findMany({
    where: { service: { date: { gte: from, lt: to } } },
    select: { userId: true, position: true },
  });
  const result: Record<string, MemberCount> = {};
  for (const r of rows) addToCount((result[r.userId] ??= emptyCount()), r.position);
  return result;
}

/**
 * The months members are shown: like memberMonths, but the current month is dropped once it is over
 * (no programmes left from today on) and a later month is shown, so a finished month isn't listed.
 */
export async function visibleMemberMonths(today: string, visibility: MonthVisibility): Promise<string[]> {
  const months = memberMonths(today, visibility);
  if (months.length < 2 || months[0] !== monthKeyOf(today)) return months;
  const left = await db.service.count({ where: { date: { gte: fromDayKey(today), lt: monthRange(months[0]).end } } });
  return left ? months : months.slice(1);
}

/**
 * Whether members can see (and sign up for) a month. Past months never; otherwise the admin's choice,
 * defaulting to: the current month shown, future months hidden until the admin shows them.
 */
export function isMonthVisible(monthKey: string, today: string, visibility: MonthVisibility): boolean {
  const current = monthKeyOf(today);
  if (monthKey < current) return false;
  return visibility[monthKey] ?? monthKey === current;
}

/** All months members may see and sign up for, in order. */
export function memberMonths(today: string, visibility: MonthVisibility): string[] {
  const candidates = new Set([monthKeyOf(today), ...Object.keys(visibility)]);
  return [...candidates].filter((m) => isMonthVisible(m, today, visibility)).sort();
}
