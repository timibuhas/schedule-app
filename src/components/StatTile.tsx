import type { ReactNode } from "react";

export function StatTile({ label, value, tone = "default", hint }: { label: string; value: ReactNode; tone?: "default" | "good" | "warn"; hint?: string }) {
  const color = tone === "good" ? "text-emerald-700" : tone === "warn" ? "text-amber-700" : "text-slate-900";
  return (
    <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 ring-inset">
      <div className="text-xs font-medium text-slate-600">{label}</div>
      <div className={`mt-0.5 text-xl font-bold ${color}`}>{value}</div>
      {hint && <div className="text-xs text-slate-600">{hint}</div>}
    </div>
  );
}
