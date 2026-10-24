import { CalendarPlus, CalendarX2 } from "lucide-react";
import Link from "next/link";
import {
  addService,
  assignSlot,
  autofillMonth,
  clearMonth,
  deleteService,
  saveTemplate,
  setNextMonthOpen,
  updateService,
} from "@/app/actions/admin";
import { ActionForm } from "@/components/ActionForm";
import { Alert } from "@/components/Alert";
import { AutoSubmitSelect } from "@/components/AutoSubmitSelect";
import { DayCard, ServiceHeader } from "@/components/DayCard";
import { EmptyState } from "@/components/EmptyState";
import { MonthNav } from "@/components/MonthNav";
import { PageHeader } from "@/components/PageHeader";
import { StatTile } from "@/components/StatTile";
import { SubmitButton } from "@/components/SubmitButton";
import { Tabs } from "@/components/Tabs";
import { requireAdmin } from "@/lib/auth";
import { addMonths, capitalize, formatDayLong, isValidMonthKey, monthKeyOf, monthLabel, monthName, RO_WEEKDAYS, todayKey } from "@/lib/dates";
import { POSITION_LABELS } from "@/lib/positions";
import { getMonthData, memberMonths, type MemberSummary, type MonthData, type ServiceView } from "@/lib/schedule";
import { getSettings, type AppSettings } from "@/lib/settings";

type Tab = "programari" | "programe" | "implicit";
// Monday first, as in the Romanian calendar
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export default async function AdminProgramPage({ searchParams }: { searchParams: Promise<{ luna?: string; tab?: string; trecute?: string }> }) {
  await requireAdmin();
  const params = await searchParams;
  const today = todayKey();
  const monthKey = isValidMonthKey(params.luna) ? params.luna : monthKeyOf(today);
  const tab: Tab = params.tab === "programe" || params.tab === "implicit" ? params.tab : "programari";
  const [data, settings] = await Promise.all([getMonthData(monthKey), getSettings()]);
  const tabHref = (t: Tab) => `/admin/program?${new URLSearchParams({ luna: monthKey, tab: t })}`;

  return (
    <>
      <PageHeader title="Program" description="Programează membrii, gestionează programele și programul implicit." />
      <Tabs
        active={tab}
        tabs={[
          { id: "programari", label: "Programări", href: tabHref("programari") },
          { id: "programe", label: "Programe", href: tabHref("programe") },
          { id: "implicit", label: "Program implicit", href: tabHref("implicit") },
        ]}
      />
      {tab !== "implicit" && <MonthNav monthKey={monthKey} basePath="/admin/program" query={{ tab }} />}
      {tab === "programari" && <AssignmentsTab data={data} today={today} showPast={params.trecute === "1"} tabHref={tabHref} />}
      {tab === "programe" && <ServicesTab data={data} today={today} settings={settings} />}
      {tab === "implicit" && <TemplateTab settings={settings} />}
    </>
  );
}

function groupByDate(services: ServiceView[]): [string, ServiceView[]][] {
  const map = new Map<string, ServiceView[]>();
  for (const s of services) map.set(s.date, [...(map.get(s.date) ?? []), s]);
  return [...map];
}

// ---------- Programări ----------

function AssignmentsTab({ data, today, showPast, tabHref }: { data: MonthData; today: string; showPast: boolean; tabHref: (t: Tab) => string }) {
  const { quota } = data;
  const upcoming = data.services.filter((s) => s.date >= today);
  const past = data.services.filter((s) => s.date < today);
  const freeAll = data.services.reduce((n, s) => n + s.slots.filter((x) => !x.assignment).length, 0);
  const freeUpcoming = upcoming.reduce((n, s) => n + s.slots.filter((x) => !x.assignment).length, 0);
  const below = data.members.filter((m) => m.count.total < quota.min);

  if (data.services.length === 0) {
    return (
      <EmptyState icon={CalendarX2} title={`Niciun program în ${monthName(data.monthKey)}`}>
        Adaugă programe din tabul <b>Programe</b> sau setează <b>Programul implicit</b> pentru lunile noi.
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Link href={tabHref("programe")} className="btn btn-primary">Adaugă un program</Link>
          <Link href={tabHref("implicit")} className="btn btn-secondary">Program implicit</Link>
        </div>
      </EmptyState>
    );
  }

  return (
    <>
      <section className="card space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label="Programe" value={data.services.length} />
          <StatTile label="Poziții libere" value={freeAll} tone={freeAll ? "warn" : "good"} hint={`din ${quota.totalSlots}`} />
          <StatTile label="Ture obligatorii / membru" value={quota.min} hint={`maxim ${quota.max}`} />
          <StatTile label="Membri sub minim" value={below.length} tone={below.length ? "warn" : "good"} hint={`din ${quota.members}`} />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <ActionForm
            action={autofillMonth}
            confirm={{
              title: "Completezi automat pozițiile libere?",
              body: `Cele ${freeUpcoming} poziții libere din programele viitoare vor fi ocupate de membrii cu cele mai puține ture, echilibrat între camere și Live. Poți modifica apoi orice poziție.`,
              confirmLabel: "Completează",
            }}
          >
            <input type="hidden" name="month" value={data.monthKey} />
            <SubmitButton className="w-full sm:w-auto">Completează automat ({freeUpcoming})</SubmitButton>
          </ActionForm>
          <ActionForm
            action={clearMonth}
            confirm={{
              title: "Ștergi programările făcute de administrator?",
              body: "Sunt eliberate toate pozițiile viitoare din această lună alocate de un administrator (inclusiv prin completare automată). Înscrierile făcute de membri rămân.",
              confirmLabel: "Da, șterge",
              danger: true,
            }}
          >
            <input type="hidden" name="month" value={data.monthKey} />
            <SubmitButton variant="danger-outline" className="w-full sm:w-auto">Șterge programările admin</SubmitButton>
          </ActionForm>
        </div>
        <details className="group">
          <summary className="flex min-h-10 cursor-pointer items-center text-sm font-semibold text-brand-800">
            Ture pe membru în {monthName(data.monthKey)}
          </summary>
          <ul className="mt-2 flex flex-wrap gap-2">
            {data.members.map((m) => (
              <li
                key={m.id}
                className={`badge text-sm ${m.count.total < quota.min ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900"}`}
              >
                {m.name}: {m.count.total}/{quota.min}
                <span className="font-normal">{m.canDirect ? `(Live ${m.count.director})` : "(camere)"}</span>
              </li>
            ))}
          </ul>
        </details>
      </section>

      {quota.directors === 0 && (
        <Alert kind="warning">
          Niciun membru nu poate fi pe poziția Live, așa că pozițiile Live nu pot fi ocupate.{" "}
          <Link href="/admin/membri" className="font-semibold underline">Alege membrii pentru Live</Link>.
        </Alert>
      )}
      {freeAll === 0 && <Alert kind="success">Toate pozițiile din {monthName(data.monthKey)} sunt ocupate.</Alert>}
      <p className="text-sm text-slate-600">Alege un nume din listă: modificarea se salvează automat.</p>

      {past.length > 0 && (
        <Link
          href={`/admin/program?${new URLSearchParams({ luna: data.monthKey, tab: "programari", ...(showPast ? {} : { trecute: "1" }) })}`}
          className="btn btn-ghost btn-sm w-full"
        >
          {showPast ? "Ascunde programele trecute" : `Arată programele trecute (${past.length})`}
        </Link>
      )}
      {groupByDate(showPast ? data.services : upcoming).map(([date, services]) => (
        <DayCard key={date} date={date} today={today}>
          {services.map((s) => <AssignCard key={s.id} service={s} members={data.members} />)}
        </DayCard>
      ))}
    </>
  );
}

function AssignCard({ service, members }: { service: ServiceView; members: MemberSummary[] }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <ServiceHeader time={service.time} note={service.note} />
      <div className="space-y-2">
        {service.slots.map(({ position, assignment }) => {
          // Live only for Live-capable members; cameras for everyone.
          const eligible = position === "DIRECTOR" ? members.filter((m) => m.canDirect) : members;
          return (
          <ActionForm key={position} action={assignSlot} resetOnError className="grid grid-cols-[7.5rem_1fr] items-center gap-2">
            <input type="hidden" name="serviceId" value={service.id} />
            <input type="hidden" name="position" value={position} />
            <span className="text-sm font-medium text-slate-700">{POSITION_LABELS[position]}</span>
            <AutoSubmitSelect
              key={assignment?.id ?? "liber"}
              name="userId"
              label={`${POSITION_LABELS[position]}, ora ${service.time}`}
              defaultValue={assignment?.userId ?? ""}
              className={assignment ? "" : "border-amber-400 bg-amber-50"}
            >
              <option value="">Liber</option>
              {/* Keep a former member visible if they still hold the slot */}
              {assignment && !eligible.some((m) => m.id === assignment.userId) && (
                <option value={assignment.userId}>{assignment.userName} (nu mai e eligibil)</option>
              )}
              {eligible.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </AutoSubmitSelect>
          </ActionForm>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Programe ----------

function ServicesTab({ data, today, settings }: { data: MonthData; today: string; settings: AppSettings }) {
  const current = monthKeyOf(today);
  const next = addMonths(current, 1);
  const visible = memberMonths(today, settings.openedMonth);
  const nextOpen = visible.includes(next);
  const firstFutureDay = `${data.monthKey}-01` > today ? `${data.monthKey}-01` : today;

  return (
    <>
      <section className="card space-y-3">
        <h3 className="font-bold text-slate-900">Ce văd membrii</h3>
        <p className="text-sm text-slate-700">
          Membrii se pot înscrie acum în: <b>{visible.map(monthLabel).join(" și ")}</b>.{" "}
          {nextOpen ? `${monthLabel(next)} a fost deschisă devreme.` : `${monthLabel(next)} se deschide automat pe 1 ${monthName(next)}.`}
        </p>
        <ActionForm action={setNextMonthOpen}>
          <input type="hidden" name="month" value={next} />
          <input type="hidden" name="open" value={nextOpen ? "0" : "1"} />
          <SubmitButton variant="secondary">{nextOpen ? `Închide ${monthLabel(next)} pentru membri` : `Deschide de acum ${monthLabel(next)}`}</SubmitButton>
        </ActionForm>
      </section>

      {data.monthKey >= current && (
        <section className="card">
          <h3 className="mb-1 font-bold text-slate-900">Adaugă program</h3>
          <p className="mb-4 text-sm text-slate-600">Orice zi și oră, de exemplu sâmbătă la 10:00.</p>
          <ActionForm action={addService} feedback="inline" resetOnSuccess className="grid gap-3 sm:grid-cols-[auto_auto_1fr_auto] sm:items-end">
            <div>
              <label htmlFor="add-date" className="label">Data</label>
              <input id="add-date" type="date" name="date" min={today} defaultValue={firstFutureDay} required className="input" />
            </div>
            <div>
              <label htmlFor="add-time" className="label">Ora</label>
              <input id="add-time" type="time" name="time" defaultValue="10:00" required className="input" />
            </div>
            <div>
              <label htmlFor="add-note" className="label">Notă (opțional)</label>
              <input id="add-note" name="note" placeholder="ex: Crăciun, botez" className="input" />
            </div>
            <SubmitButton>
              <CalendarPlus className="size-4" aria-hidden /> Adaugă
            </SubmitButton>
          </ActionForm>
        </section>
      )}

      <section className="card">
        <h3 className="mb-3 font-bold text-slate-900">Programele din {monthName(data.monthKey)} ({data.services.length})</h3>
        {data.services.length === 0 ? (
          <p className="text-sm text-slate-600">
            Niciun program încă. Adaugă unul mai sus sau verifică <b>Programul implicit</b>.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.services.map((s) => (
              <ServiceRow key={s.id} service={s} past={s.date < today} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function ServiceRow({ service, past }: { service: ServiceView; past: boolean }) {
  const taken = service.slots.filter((x) => x.assignment).length;
  return (
    <li className={`py-3 ${past ? "opacity-70" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-slate-900">{capitalize(formatDayLong(service.date))}, ora {service.time}</p>
          <p className="text-sm text-slate-600">
            {taken}/4 ocupate{service.note ? ` · ${service.note}` : ""}
          </p>
        </div>
        <ActionForm
          action={deleteService}
          confirm={{
            title: "Ștergi acest program?",
            body: `${formatDayLong(service.date)}, ora ${service.time}.${taken ? ` Cele ${taken} persoane programate vor fi scoase din program.` : ""} Acțiunea nu poate fi anulată.`,
            confirmLabel: "Da, șterge programul",
            danger: true,
          }}
        >
          <input type="hidden" name="serviceId" value={service.id} />
          <SubmitButton variant="danger-outline" size="sm">Șterge</SubmitButton>
        </ActionForm>
      </div>
      <details className="mt-2">
        <summary className="inline-flex min-h-9 cursor-pointer items-center text-sm font-semibold text-brand-800">Modifică data, ora sau nota</summary>
        <ActionForm action={updateService} feedback="inline" className="mt-2 grid gap-2 sm:grid-cols-[auto_auto_1fr_auto] sm:items-end">
          <input type="hidden" name="serviceId" value={service.id} />
          <div>
            <label htmlFor={`d-${service.id}`} className="label">Data</label>
            <input id={`d-${service.id}`} type="date" name="date" defaultValue={service.date} required className="input" />
          </div>
          <div>
            <label htmlFor={`t-${service.id}`} className="label">Ora</label>
            <input id={`t-${service.id}`} type="time" name="time" defaultValue={service.time} required className="input" />
          </div>
          <div>
            <label htmlFor={`n-${service.id}`} className="label">Notă</label>
            <input id={`n-${service.id}`} name="note" defaultValue={service.note ?? ""} className="input" />
          </div>
          <SubmitButton variant="secondary">Salvează</SubmitButton>
        </ActionForm>
      </details>
    </li>
  );
}

// ---------- Program implicit ----------

function TemplateTab({ settings }: { settings: AppSettings }) {
  return (
    <section className="card">
      <h3 className="mb-1 font-bold text-slate-900">Program implicit pentru lunile noi</h3>
      <p className="mb-4 text-sm text-slate-600">
        Scrie orele pentru fiecare zi, separate prin virgulă (ex: 10:00, 17:00). Lasă gol zilele fără program. Se aplică doar lunilor
        care nu au fost încă deschise; programele existente le modifici din tabul <b>Programe</b>.
      </p>
      <ActionForm action={saveTemplate} feedback="inline" className="space-y-3">
        {WEEK_ORDER.map((wd) => (
          <div key={wd} className="grid grid-cols-[6.5rem_1fr] items-center gap-3">
            <label htmlFor={`day${wd}`} className="text-sm font-semibold text-slate-800">{capitalize(RO_WEEKDAYS[wd])}</label>
            <input
              id={`day${wd}`}
              name={`day${wd}`}
              defaultValue={settings.template.filter((t) => t.weekday === wd).map((t) => t.time).join(", ")}
              placeholder="fără program"
              className="input"
            />
          </div>
        ))}
        <SubmitButton>Salvează programul implicit</SubmitButton>
      </ActionForm>
    </section>
  );
}
