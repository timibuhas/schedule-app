import type { ReactNode } from "react";
import { capitalize, formatDayLong } from "@/lib/dates";

/** One calendar day with its programmes side by side. */
export function DayCard({ date, today, children }: { date: string; today: string; children: ReactNode }) {
  const isToday = date === today;
  return (
    <section className={`card ${date < today ? "opacity-70" : ""}`} aria-label={formatDayLong(date)}>
      <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
        {capitalize(formatDayLong(date))}
        {isToday && <span className="badge bg-brand-100 text-brand-800">Azi</span>}
      </h3>
      <div className="grid gap-3 md:grid-cols-2">{children}</div>
    </section>
  );
}

export function ServiceHeader({ time, note, actions }: { time: string; note: string | null; actions?: ReactNode }) {
  return (
    <div className="mb-2 flex items-start justify-between gap-2">
      <div>
        <span className="text-lg font-bold text-slate-900">ora {time}</span>
        {note && <p className="text-sm text-slate-600">{note}</p>}
      </div>
      {actions}
    </div>
  );
}
