import { buildCalendar, type CalendarEvent } from "@/lib/calendar";
import { addDays, dayKey, fromDayKey, todayKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { POSITION_LABELS, POSITIONS } from "@/lib/positions";

export const dynamic = "force-dynamic";

/** Reminders: the evening before (18h earlier) and 2 hours before. */
const ALARMS = [18 * 60, 120];
/** Past events kept in the feed, so recent shifts don't vanish immediately. */
const PAST_DAYS = 30;

/**
 * Personal calendar feed: /calendar/<token>.ics. The token in the URL is the only credential,
 * because calendar apps can't log in. Members get their own shifts; admins get every programme.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const token = (await params).file.replace(/\.ics$/, "");
  const user = token.length >= 20 ? await db.user.findUnique({ where: { calendarToken: token } }) : null;
  if (!user || user.status !== "ACTIVE") return new Response("Not found", { status: 404 });

  const from = fromDayKey(addDays(todayKey(), -PAST_DAYS));
  const services = await db.service.findMany({
    where: { date: { gte: from }, ...(user.role === "ADMIN" ? {} : { assignments: { some: { userId: user.id } } }) },
    orderBy: [{ date: "asc" }, { time: "asc" }],
    include: { assignments: { include: { user: { select: { name: true } } } } },
  });

  const events: CalendarEvent[] = services.map((s) => {
    const crew = POSITIONS.map((p) => {
      const a = s.assignments.find((x) => x.position === p);
      return `${POSITION_LABELS[p]}: ${a ? a.user.name : "liber"}`;
    });
    const note = s.note ? `${s.note}\n\n` : "";
    if (user.role === "ADMIN") {
      const free = POSITIONS.length - s.assignments.length;
      return {
        uid: `service-${s.id}@geneza-live`,
        date: dayKey(s.date),
        time: s.time,
        summary: `Geneza Live${free ? ` – ${free} ${free === 1 ? "poziție liberă" : "poziții libere"}` : ""}`,
        description: `${note}${crew.join("\n")}`,
        alarms: free ? [3 * 24 * 60] : [],
      };
    }
    const mine = s.assignments.find((a) => a.userId === user.id)!;
    return {
      uid: `assignment-${mine.id}@geneza-live`,
      date: dayKey(s.date),
      time: s.time,
      summary: `${POSITION_LABELS[mine.position]} · Geneza Live`,
      description: `${note}Echipa:\n${crew.join("\n")}`,
      alarms: ALARMS,
    };
  });

  const name = user.role === "ADMIN" ? "Geneza Live – Program" : "Geneza Live – Turele mele";
  return new Response(buildCalendar(name, events), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="geneza-live.ics"',
      "Cache-Control": "private, max-age=300",
    },
  });
}
