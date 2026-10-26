import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { addMonths, monthLabel } from "@/lib/dates";

/**
 * Month switcher. `min`/`max` limit navigation; `lockedHint` explains why the next month is unavailable.
 * `query` keeps other URL params (e.g. the active tab). `titleAddon` sits next to the month name (e.g. a visibility toggle).
 */
export function MonthNav({ monthKey, basePath, min, max, lockedHint, query = {}, titleAddon }: {
  monthKey: string;
  basePath: string;
  min?: string;
  max?: string;
  lockedHint?: string;
  query?: Record<string, string>;
  titleAddon?: React.ReactNode;
}) {
  const href = (m: string) => `${basePath}?${new URLSearchParams({ ...query, luna: m })}`;
  const prev = addMonths(monthKey, -1);
  const next = addMonths(monthKey, 1);
  const arrow = "btn btn-secondary size-11 px-0";
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        {!min || prev >= min ? (
          <Link href={href(prev)} className={arrow} aria-label={`Luna anterioară: ${monthLabel(prev)}`}>
            <ChevronLeft className="size-5" />
          </Link>
        ) : (
          <span className="size-11" />
        )}
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">{monthLabel(monthKey)}</h2>
          {titleAddon}
        </div>
        {!max || next <= max ? (
          <Link href={href(next)} className={arrow} aria-label={`Luna următoare: ${monthLabel(next)}`}>
            <ChevronRight className="size-5" />
          </Link>
        ) : (
          <span className="size-11" />
        )}
      </div>
      {lockedHint && <p className="mt-1 text-center text-sm text-slate-600">{lockedHint}</p>}
    </div>
  );
}
