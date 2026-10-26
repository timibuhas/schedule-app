import { CalendarPlus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { QuotaCard } from "@/components/QuotaCard";
import { requireUser } from "@/lib/auth";
import { capitalize, dayKey, formatDayLong, fromDayKey, todayKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { POSITION_LABELS } from "@/lib/positions";
import { emptyCount } from "@/lib/quota";
import { getMonthData, visibleMemberMonths } from "@/lib/schedule";
import { getSettings } from "@/lib/settings";

export default async function MyShiftsPage() {
  const user = await requireUser();
  if (user.role === "ADMIN") redirect("/admin/program");
  const today = todayKey();
  const months = await visibleMemberMonths(today, (await getSettings()).monthVisibility);
  const [assignments, monthData] = await Promise.all([
    db.assignment.findMany({
      where: { userId: user.id, service: { date: { gte: fromDayKey(today) } } },
      include: { service: true },
      orderBy: [{ service: { date: "asc" } }, { service: { time: "asc" } }],
    }),
    Promise.all(months.map(getMonthData)),
  ]);

  return (
    <>
      <PageHeader title="Turele mele" />
      <div className="grid gap-4 md:grid-cols-2">
        {monthData.filter((m) => m.services.some((s) => s.date >= today)).map((m) => (
          <QuotaCard key={m.monthKey} count={m.counts[user.id] ?? emptyCount()} quota={m.quota} monthKey={m.monthKey} />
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
                  <p className="font-semibold text-slate-900">{capitalize(formatDayLong(date))}, ora {a.service.time}</p>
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
