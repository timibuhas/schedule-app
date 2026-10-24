import { CheckCircle2 } from "lucide-react";
import { monthName } from "@/lib/dates";
import { POSITION_LABELS } from "@/lib/positions";
import { CAMERA_POSITIONS, type MemberCount, type MonthQuota } from "@/lib/quota";

export function QuotaCard({ count, quota, monthKey, canDirect }: { count: MemberCount; quota: MonthQuota; monthKey: string; canDirect: boolean }) {
  const liveRange = quota.directorMin === quota.directorMax ? `${quota.directorMax}` : `${quota.directorMin}–${quota.directorMax}`;
  const done = count.total >= quota.min;
  const pct = quota.min ? Math.min(100, Math.round((count.total / quota.min) * 100)) : 100;
  const left = Math.max(0, quota.min - count.total);
  return (
    <section className={`card ${done ? "" : "border-amber-300 bg-amber-50/60"}`} aria-label={`Turele tale în ${monthName(monthKey)}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-700">Turele tale în {monthName(monthKey)}</p>
          <p className="mt-0.5 text-2xl font-bold text-slate-900">
            {count.total} <span className="text-base font-semibold text-slate-600">din {quota.min} obligatorii</span>
          </p>
        </div>
        {done && <CheckCircle2 className="size-8 text-emerald-600" aria-label="Complet" />}
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={count.total} aria-valuemin={0} aria-valuemax={quota.min}>
        <div className={`h-full rounded-full ${done ? "bg-emerald-500" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
      </div>
      <p className={`mt-3 text-sm ${done ? "text-emerald-800" : "font-medium text-amber-900"}`}>
        {done
          ? "Ai acoperit turele obligatorii. Mulțumim!"
          : `Mai alege ${left} ${left === 1 ? "tură" : "ture"}: apasă „Mă înscriu” pe o poziție liberă.`}
      </p>
      <p className="mt-1 text-sm text-slate-600">
        {canDirect
          ? `Poți lua cel mult ${quota.max} ture: ${liveRange} pe poziția Live (ai ${count.director}), restul la camere.`
          : `Poți lua cel mult ${quota.max} ture, la camere.`}
      </p>
      <p className="mt-1 text-sm text-slate-600">
        Camere: {CAMERA_POSITIONS.map((p) => `${POSITION_LABELS[p].replace("Camera ", "")} ${count.byPosition[p]}`).join(" · ")}. Alternează
        camerele: te poți înscrie la camera la care ai fost cel mai rar.
      </p>
    </section>
  );
}
