import { CalendarCheck, CalendarPlus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert } from "@/components/Alert";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { QuotaCard } from "@/components/QuotaCard";
import { requireUser } from "@/lib/auth";
import { capitalize, dayKey, formatDayLong, fromDayKey, todayKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { POSITION_LABELS } from "@/lib/positions";
import { emptyCount } from "@/lib/quota";
import { canWithdraw, getMonthData, memberMonths } from "@/lib/schedule";
import { getSettings } from "@/lib/settings";

export default async function MyShiftsPage() {
  const user = await requireUser();
  if (user.role === "ADMIN") redirect("/admin/program");
  const today = todayKey();
  const months = memberMonths(today, (await getSettings()).openedMonth);
  const [assignments, monthData, me] = await Promise.all([
    db.assignment.findMany({
      where: { userId: user.id, service: { date: { gte: fromDayKey(today) } } },
      include: { service: true },
      orderBy: [{ service: { date: "asc" } }, { service: { time: "asc" } }],
    }),
    Promise.all(months.map(getMonthData)),
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { calendarToken: true } }),
  ]);

  return (
    <>
      <PageHeader title="Turele mele" description="Unde ești programat și câte ture mai ai de ales." />
      {!me.calendarToken && (
        <Alert>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span>Vrei turele direct în calendarul telefonului, cu memento-uri?</span>
            <Link href="/app/profil#calendar" className="inline-flex items-center gap-1 font-semibold underline">
              <CalendarCheck className="size-4" aria-hidden /> Activează calendarul
            </Link>
          </span>
        </Alert>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {monthData.map((m) => (
          <QuotaCard key={m.monthKey} count={m.counts[user.id] ?? emptyCount()} quota={m.quota} monthKey={m.monthKey} canDirect={user.canDirect} />
        ))}
      </div>

      {assignments.length === 0 ? (
        <EmptyState icon={CalendarPlus} title="Nu ești programat încă">
          <Link href="/app" className="btn btn-primary mt-3">Alege prima ta tură</Link>
        </EmptyState>
      ) : (
        <section className="card">
          <h2 className="mb-2 font-bold text-slate-900">Următoarele ture</h2>
          <ul className="divide-y divide-slate-100">
            {assignments.map((a) => {
              const date = dayKey(a.service.date);
              return (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
                  <div>
                    <p className="font-semibold text-slate-900">{capitalize(formatDayLong(date))}, ora {a.service.time}</p>
                    <p className="text-sm text-slate-600">
                      {canWithdraw(date, today) ? "Te poți retrage din pagina Program." : "Nu te mai poți retrage singur (mai puțin de 3 zile)."}
                    </p>
                  </div>
                  <span className="badge bg-brand-100 text-sm text-brand-800">{POSITION_LABELS[a.position]}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
