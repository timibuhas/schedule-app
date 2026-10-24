import { BarChart3 } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { requireAdmin } from "@/lib/auth";
import { addMonths, capitalize, fromDayKey, monthKeyOf, monthLabel, monthName, todayKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { POSITIONS } from "@/lib/positions";
import { emptyCount } from "@/lib/quota";
import { getRoleHistory } from "@/lib/schedule";

const MONTHS_BACK = 6;

export default async function StatsPage() {
  await requireAdmin();
  const current = monthKeyOf(todayKey());
  const months = Array.from({ length: MONTHS_BACK + 2 }, (_, i) => addMonths(current, i - MONTHS_BACK + 1));
  const [members, perMonth] = await Promise.all([
    db.user.findMany({ where: { status: "ACTIVE", role: "MEMBER" }, orderBy: { name: "asc" } }),
    Promise.all(months.map((m) => getRoleHistory(fromDayKey(`${m}-01`), fromDayKey(`${addMonths(m, 1)}-01`)))),
  ]);

  const totals = Object.fromEntries(
    members.map((m) => {
      const t = emptyCount();
      for (const month of perMonth) {
        const c = month[m.id];
        if (c) {
          t.total += c.total;
          t.director += c.director;
          t.camera += c.camera;
          for (const pos of POSITIONS) t.byPosition[pos] += c.byPosition[pos];
        }
      }
      return [m.id, t];
    }),
  );
  const avg = members.length ? Object.values(totals).reduce((s, t) => s + t.total, 0) / members.length : 0;
  const maxTotal = Math.max(1, ...Object.values(totals).map((t) => t.total));
  const isLow = (total: number) => total < avg * 0.8;
  const period = `${monthLabel(months[0])} – ${monthLabel(months[months.length - 1])}`;

  return (
    <>
      <PageHeader
        title="Statistici"
        description={`Câte ture a făcut fiecare membru în perioada ${period}. Media: ${avg.toFixed(1)} ture.`}
      />
      {members.length === 0 ? (
        <EmptyState icon={BarChart3} title="Încă nu sunt date">Statisticile apar după ce membrii sunt programați.</EmptyState>
      ) : (
        <>
          <p className="flex items-center gap-2 text-sm text-slate-700">
            <span className="badge bg-amber-100 text-amber-900">sub medie</span> = cu peste 20% mai puține ture decât media echipei.
          </p>

          {/* Phones: one card per member */}
          <ul className="space-y-3 sm:hidden">
            {members.map((m) => {
              const t = totals[m.id];
              return (
                <li key={m.id} className="card">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">{m.name}</p>
                    {isLow(t.total) && <span className="badge bg-amber-100 text-amber-900">sub medie</span>}
                  </div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200">
                    <div className={`h-full rounded-full ${isLow(t.total) ? "bg-amber-500" : "bg-brand-600"}`} style={{ width: `${(t.total / maxTotal) * 100}%` }} />
                  </div>
                  <p className="mt-2 text-sm text-slate-700">
                    <b>{t.total}</b> ture · Live {t.director} · Față {t.byPosition.CAMERA_1} · Mijloc {t.byPosition.CAMERA_2} · Spate{" "}
                    {t.byPosition.CAMERA_3}
                  </p>
                </li>
              );
            })}
          </ul>

          {/* Larger screens: month-by-month table */}
          <div className="card hidden overflow-x-auto p-0 sm:block">
            <table className="w-full text-sm">
              <caption className="sr-only">Ture pe membru și lună</caption>
              <thead className="bg-slate-50 text-left text-slate-700">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Membru</th>
                  {months.map((m) => (
                    <th key={m} scope="col" className={`px-2 py-3 text-center font-semibold ${m === current ? "text-brand-800" : ""}`}>
                      {capitalize(monthName(m).slice(0, 3))}
                      {m === current && <span className="sr-only"> (luna curentă)</span>}
                    </th>
                  ))}
                  <th scope="col" className="px-2 py-3 text-center font-semibold">Total</th>
                  <th scope="col" className="px-2 py-3 text-center font-semibold">Live</th>
                  <th scope="col" className="px-2 py-3 text-center font-semibold">Față</th>
                  <th scope="col" className="px-2 py-3 text-center font-semibold">Mijloc</th>
                  <th scope="col" className="px-2 py-3 text-center font-semibold">Spate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => {
                  const t = totals[m.id];
                  return (
                    <tr key={m.id} className={isLow(t.total) ? "bg-amber-50" : ""}>
                      <th scope="row" className="px-4 py-3 text-left font-semibold text-slate-900">
                        {m.name}{" "}
                        {!m.canDirect && <span className="badge ml-1 bg-slate-100 text-slate-700">doar camere</span>}
                        {isLow(t.total) && <span className="badge ml-1 bg-amber-100 text-amber-900">sub medie</span>}
                      </th>
                      {perMonth.map((month, i) => (
                        <td key={months[i]} className={`px-2 py-3 text-center ${months[i] === current ? "bg-brand-50/60 font-semibold" : ""}`}>
                          {month[m.id]?.total ?? 0}
                        </td>
                      ))}
                      <td className="px-2 py-3 text-center font-bold">{t.total}</td>
                      <td className="px-2 py-3 text-center">{t.director}</td>
                      <td className="px-2 py-3 text-center">{t.byPosition.CAMERA_1}</td>
                      <td className="px-2 py-3 text-center">{t.byPosition.CAMERA_2}</td>
                      <td className="px-2 py-3 text-center">{t.byPosition.CAMERA_3}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
