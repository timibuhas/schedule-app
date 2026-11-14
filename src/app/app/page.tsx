import { CalendarX2 } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signUp, withdraw } from "@/app/actions/member";
import { ActionForm } from "@/components/ActionForm";
import { Alert } from "@/components/Alert";
import { DayCard, ServiceHeader } from "@/components/DayCard";
import { EmptyState } from "@/components/EmptyState";
import { MonthNav } from "@/components/MonthNav";
import { PageHeader } from "@/components/PageHeader";
import { QuotaCard } from "@/components/QuotaCard";
import { SubmitButton } from "@/components/SubmitButton";
import { requireUser } from "@/lib/auth";
import { addMonths, formatDayLong, monthLabel, monthName, todayKey } from "@/lib/dates";
import { POSITION_LABELS } from "@/lib/positions";
import { emptyCount, isCameraInRotation, type MemberCount } from "@/lib/quota";
import { getMonthData, visibleMemberMonths, type ServiceView } from "@/lib/schedule";
import { getSettings } from "@/lib/settings";

export default async function ProgramPage({ searchParams }: { searchParams: Promise<{ luna?: string; trecute?: string }> }) {
  const user = await requireUser();
  if (user.role === "ADMIN") redirect("/admin/program");
  const { luna, trecute } = await searchParams;
  const today = todayKey();
  const { monthVisibility, positionRotation } = await getSettings();
  const months = await visibleMemberMonths(today, monthVisibility);
  if (months.length === 0) {
    return (
      <>
        <PageHeader title="Program" />
        <EmptyState icon={CalendarX2} title="Niciun program publicat">Administratorul nu a publicat încă programul. Revino mai târziu.</EmptyState>
      </>
    );
  }
  const monthKey = luna && months.includes(luna) ? luna : months[0];
  const data = await getMonthData(monthKey);
  const myCount = data.counts[user.id] ?? emptyCount();

  const showPast = trecute === "1";
  const past = data.services.filter((s) => s.date < today);
  const upcoming = data.services.filter((s) => s.date >= today);
  const shown = showPast ? data.services : upcoming;
  const freeUpcoming = upcoming.reduce((n, s) => n + s.slots.filter((x) => !x.assignment).length, 0);

  const isLast = monthKey === months[months.length - 1];
  const after = addMonths(monthKey, 1);
  const lockedHint = isLast ? `${monthLabel(after)} se deschide pentru înscrieri pe 1 ${monthName(after)}.` : undefined;

  return (
    <>
      <PageHeader title="Program" />
      <MonthNav monthKey={monthKey} basePath="/app" min={months[0]} max={months[months.length - 1]} lockedHint={lockedHint} />
      {/* Mandatory shifts only matter while there is still something to sign up for. */}
      {upcoming.length > 0 && <QuotaCard count={myCount} quota={data.quota} monthKey={monthKey} />}

      {upcoming.length > 0 && freeUpcoming === 0 && (
        <Alert kind={myCount.total < data.quota.min ? "warning" : "success"}>
          Toate pozițiile din {monthName(monthKey)} sunt ocupate.
          {myCount.total < data.quota.min && " Dacă nu ai ajuns la turele obligatorii, vorbește cu un administrator."}
        </Alert>
      )}

      {data.services.length === 0 ? (
        <EmptyState icon={CalendarX2} title="Niciun program în această lună">
          Administratorul nu a publicat încă programele. Revino mai târziu.
        </EmptyState>
      ) : (
        <>
          {past.length > 0 && (
            <Link
              href={`/app?${new URLSearchParams({ luna: monthKey, ...(showPast ? {} : { trecute: "1" }) })}`}
              className="btn btn-ghost btn-sm w-full"
            >
              {showPast ? "Ascunde programele trecute" : `Arată programele trecute (${past.length})`}
            </Link>
          )}
          {upcoming.length === 0 && !showPast && (
            <EmptyState icon={CalendarX2} title="Nu mai sunt programe luna aceasta">
              Toate programele din {monthName(monthKey)} au trecut.
            </EmptyState>
          )}
          {groupByDate(shown).map(([date, services]) => (
            <DayCard key={date} date={date} today={today}>
              {services.map((s) => (
                <ServiceCard key={s.id} service={s} userId={user.id} canDirect={user.canDirect} count={myCount} past={date < today} rotation={positionRotation} />
              ))}
            </DayCard>
          ))}
        </>
      )}
    </>
  );
}

function groupByDate(services: ServiceView[]): [string, ServiceView[]][] {
  const map = new Map<string, ServiceView[]>();
  for (const s of services) map.set(s.date, [...(map.get(s.date) ?? []), s]);
  return [...map];
}

function ServiceCard({ service, userId, canDirect, count, past, rotation }: {
  service: ServiceView;
  userId: string;
  canDirect: boolean;
  count: MemberCount;
  past: boolean;
  rotation: boolean;
}) {
  const iAmIn = service.slots.some((x) => x.assignment?.userId === userId);
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <ServiceHeader time={service.time} note={service.note} />
      <ul className="space-y-2">
        {service.slots.map(({ position, assignment }) => {
          const mine = assignment?.userId === userId;
          return (
            <li
              key={position}
              className={`flex min-h-14 items-center justify-between gap-2 rounded-lg px-3 py-1.5 ${
                mine ? "bg-brand-50 ring-2 ring-brand-500" : "bg-slate-50"
              }`}
            >
              <span className="text-sm font-medium text-slate-700">{POSITION_LABELS[position]}</span>
              {assignment ? (
                <span className="flex items-center gap-2">
                  <span className={`text-sm ${mine ? "font-bold text-brand-800" : "font-semibold text-slate-900"}`}>
                    {mine ? "Tu" : assignment.userName}
                  </span>
                  {mine && !past && (
                    <ActionForm
                      action={withdraw}
                      confirm={{
                        title: "Renunți la această tură?",
                        body: `${POSITION_LABELS[position]}, ${formatDayLong(service.date)}, ora ${service.time}. Poziția va deveni liberă pentru ceilalți.`,
                        confirmLabel: "Da, renunț",
                        danger: true,
                      }}
                    >
                      <input type="hidden" name="assignmentId" value={assignment.id} />
                      <SubmitButton variant="danger-outline" size="sm">Renunț</SubmitButton>
                    </ActionForm>
                  )}
                </span>
              ) : past ? (
                <span className="text-sm text-slate-600">Neocupat</span>
              ) : iAmIn ? (
                <span className="text-sm text-slate-600">Liber</span>
              ) : position === "DIRECTOR" && !canDirect ? (
                <span className="text-right text-sm text-slate-600">Liber · doar membrii desemnați</span>
              ) : rotation && position !== "DIRECTOR" && !isCameraInRotation(count, position) ? (
                <span className="text-right text-sm text-slate-600">Liber · alege altă cameră</span>
              ) : (
                <ActionForm action={signUp}>
                  <input type="hidden" name="serviceId" value={service.id} />
                  <input type="hidden" name="position" value={position} />
                  <SubmitButton className="px-3">Mă înscriu</SubmitButton>
                </ActionForm>
              )}
            </li>
          );
        })}
      </ul>
      {iAmIn && !past && <p className="mt-2 text-xs text-slate-600">Ești deja în acest program, pe o singură poziție.</p>}
    </div>
  );
}
