import { CalendarPlus, CalendarX2, Eye, EyeOff, Pencil } from "lucide-react";
import Link from "next/link";
import {
  addService,
  assignSlot,
  autofillMonth,
  clearMonth,
  deleteService,
  saveTemplate,
  setMonthVisibility,
  setSignUpRule,
  updateService,
} from "@/app/actions/admin";
import { ActionForm } from "@/components/ActionForm";
import { Alert } from "@/components/Alert";
import { AutoSubmitSelect } from "@/components/AutoSubmitSelect";
import { DayCard } from "@/components/DayCard";
import { EmptyState } from "@/components/EmptyState";
import { Expandable } from "@/components/Expandable";
import { MonthNav } from "@/components/MonthNav";
import { PageHeader } from "@/components/PageHeader";
import { Popover } from "@/components/Popover";
import { StatTile } from "@/components/StatTile";
import { SubmitButton } from "@/components/SubmitButton";
import { SwitchButton } from "@/components/SwitchButton";
import { Tabs } from "@/components/Tabs";
import { requireAdmin } from "@/lib/auth";
import { capitalize, formatDayLong, isValidMonthKey, monthKeyOf, monthName, RO_WEEKDAYS, todayKey } from "@/lib/dates";
import { POSITION_LABELS } from "@/lib/positions";
import type { MonthQuota } from "@/lib/quota";
import { getMonthData, isMonthVisible, type MemberSummary, type MonthData, type ServiceView } from "@/lib/schedule";
import { getSettings, type AppSettings, type SignUpRule } from "@/lib/settings";

type Tab = "programari" | "implicit";
// Monday first, as in the Romanian calendar
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export default async function AdminProgramPage({ searchParams }: { searchParams: Promise<{ luna?: string; tab?: string; trecute?: string }> }) {
  await requireAdmin();
  const params = await searchParams;
  const today = todayKey();
  const monthKey = isValidMonthKey(params.luna) ? params.luna : monthKeyOf(today);
  const tab: Tab = params.tab === "implicit" ? "implicit" : "programari";
  const [data, settings] = await Promise.all([getMonthData(monthKey), getSettings()]);
  const tabHref = (t: Tab) => `/admin/program?${new URLSearchParams({ luna: monthKey, tab: t })}`;
  const isPast = monthKey < monthKeyOf(today);
  // "Rezumat" sits next to "Adaugă program" (alone on past months, where nothing can be added).
  const summary = data.services.length > 0 && (
    <Popover label="Rezumat" align="left">
      <MonthSummary data={data} today={today} />
    </Popover>
  );

  return (
    <>
      <PageHeader title="Program" />
      {tab === "programari" && (isPast ? summary : <AddService monthKey={monthKey} today={today} extra={summary} />)}
      <Tabs
        active={tab}
        tabs={[
          { id: "programari", label: "Programări", href: tabHref("programari") },
          { id: "implicit", label: "Program implicit", href: tabHref("implicit") },
        ]}
      />
      {tab === "programari" && (
        <AssignmentsTab
          data={data}
          today={today}
          showPast={params.trecute === "1"}
          visible={isMonthVisible(monthKey, today, settings.monthVisibility)}
          isPast={isPast}
          tabHref={tabHref}
        />
      )}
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

function AssignmentsTab({ data, today, showPast, visible, isPast, tabHref }: {
  data: MonthData;
  today: string;
  showPast: boolean;
  /** Whether members currently see this month */
  visible: boolean;
  isPast: boolean;
  tabHref: (t: Tab) => string;
}) {
  const upcoming = data.services.filter((s) => s.date >= today);
  const past = data.services.filter((s) => s.date < today);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-5">
      <div className="min-w-0 space-y-5">
        <MonthNav
          monthKey={data.monthKey}
          basePath="/admin/program"
          query={{ tab: "programari" }}
          titleAddon={!isPast && <VisibilityToggle monthKey={data.monthKey} visible={visible} />}
        />

        {data.services.length === 0 ? (
          <EmptyState icon={CalendarX2} title={`Niciun program în ${monthName(data.monthKey)}`}>
            {isPast ? "Nu au existat programe în această lună" : "Adaugă un program cu butonul de sus"}, sau setează{" "}
            <Link href={tabHref("implicit")} className="font-semibold text-brand-700 underline">Programul implicit</Link> pentru lunile noi.
          </EmptyState>
        ) : (
          <>
            <MemberStrip members={data.members} quota={data.quota} />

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
        )}
      </div>

      {data.services.length > 0 && <MemberPanel members={data.members} quota={data.quota} monthKey={data.monthKey} />}
    </div>
  );
}

/** Eye icon next to the month name: whether members can see (and sign up for) this month. */
function VisibilityToggle({ monthKey, visible }: { monthKey: string; visible: boolean }) {
  const label = visible ? "Vizibilă pentru membri. Apasă pentru a o ascunde." : "Ascunsă membrilor. Apasă pentru a o afișa.";
  return (
    <ActionForm action={setMonthVisibility}>
      <input type="hidden" name="month" value={monthKey} />
      <input type="hidden" name="visible" value={visible ? "0" : "1"} />
      <button
        type="submit"
        title={label}
        aria-label={label}
        className={`flex size-10 items-center justify-center rounded-full transition ${
          visible ? "bg-brand-50 text-brand-700 hover:bg-brand-100" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
        }`}
      >
        {visible ? <Eye className="size-5" aria-hidden /> : <EyeOff className="size-5" aria-hidden />}
      </button>
    </ActionForm>
  );
}

/** Stats and month-wide actions, shown in the "Rezumat" pop-up. */
function MonthSummary({ data, today }: { data: MonthData; today: string }) {
  const { quota } = data;
  const freeAll = data.services.reduce((n, s) => n + s.slots.filter((x) => !x.assignment).length, 0);
  const freeUpcoming = data.services
    .filter((s) => s.date >= today)
    .reduce((n, s) => n + s.slots.filter((x) => !x.assignment).length, 0);
  const below = data.members.filter((m) => m.count.total < quota.min);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <StatTile label="Programe" value={data.services.length} />
        <StatTile label="Poziții libere" value={freeAll} tone={freeAll ? "warn" : "good"} hint={`din ${quota.totalSlots}`} />
        <StatTile label="Ture obligatorii / membru" value={quota.min} hint={`maxim ${quota.max}`} />
        <StatTile label="Membri sub minim" value={below.length} tone={below.length ? "warn" : "good"} hint={`din ${quota.members}`} />
      </div>
      {freeAll === 0 && <Alert kind="success">Toate pozițiile din {monthName(data.monthKey)} sunt ocupate.</Alert>}
      <div className="flex flex-col gap-2">
        <ActionForm
          action={autofillMonth}
          confirm={{
            title: "Completezi automat pozițiile libere?",
            body: `Cele ${freeUpcoming} poziții libere din programele viitoare vor fi ocupate de membrii cu cele mai puține ture, echilibrat între camere și Live. Poți modifica apoi orice poziție.`,
            confirmLabel: "Completează",
          }}
        >
          <input type="hidden" name="month" value={data.monthKey} />
          <SubmitButton className="w-full">Completează automat ({freeUpcoming})</SubmitButton>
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
          <SubmitButton variant="danger-outline" className="w-full">Șterge programările admin</SubmitButton>
        </ActionForm>
      </div>
    </div>
  );
}

function memberTone(total: number, quota: MonthQuota) {
  return total < quota.min ? "bg-amber-100 text-amber-900 ring-amber-200" : "bg-emerald-100 text-emerald-900 ring-emerald-200";
}

/** Shifts per member as a scrollable row (phones and tablets; the side panel takes over on wide screens). */
function MemberStrip({ members, quota }: { members: MemberSummary[]; quota: MonthQuota }) {
  return (
    <ul className="-mx-1 flex min-w-0 gap-2 overflow-x-auto px-1 pb-1 lg:hidden" aria-label="Ture pe membru">
      {members.map((m) => (
        <li key={m.id} className={`badge shrink-0 py-1 text-sm ring-1 ring-inset ${memberTone(m.count.total, quota)}`}>
          {m.name} {m.count.total}/{quota.min}
        </li>
      ))}
    </ul>
  );
}

/** Shifts per member, always visible next to the schedule on wide screens. */
function MemberPanel({ members, quota, monthKey }: { members: MemberSummary[]; quota: MonthQuota; monthKey: string }) {
  return (
    <aside className="card sticky top-20 hidden p-4 lg:block" aria-label="Ture pe membru">
      <h3 className="font-bold text-slate-900">Ture pe membru</h3>
      <p className="mb-3 text-xs text-slate-600">{capitalize(monthName(monthKey))} · minim {quota.min}</p>
      <ul className="space-y-1.5">
        {members.map((m) => (
          <li key={m.id} className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm ring-1 ring-inset ${memberTone(m.count.total, quota)}`}>
            <span className="truncate font-medium">{m.name}</span>
            <span className="shrink-0 font-semibold">
              {m.count.total}/{quota.min}
              {m.canDirect && <span className="ml-1 font-normal">· Live {m.count.director}</span>}
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function AddService({ monthKey, today, extra }: { monthKey: string; today: string; extra?: React.ReactNode }) {
  const firstFutureDay = `${monthKey}-01` > today ? `${monthKey}-01` : today;
  return (
    <Expandable label="Adaugă program" variant="primary" icon={<CalendarPlus className="size-4" aria-hidden />} actions={extra}>
      <div className="card">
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
          <SubmitButton>Adaugă</SubmitButton>
        </ActionForm>
      </div>
    </Expandable>
  );
}

function AssignCard({ service, members }: { service: ServiceView; members: MemberSummary[] }) {
  const taken = service.slots.filter((x) => x.assignment).length;
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <Expandable
        header={
          <div>
            <span className="text-lg font-bold text-slate-900">ora {service.time}</span>
            {service.note && <p className="text-sm text-slate-600">{service.note}</p>}
          </div>
        }
        label="Modifică"
        icon={<Pencil className="size-4" aria-hidden />}
        actions={
          <ActionForm
            action={deleteService}
            confirm={{
              title: "Ștergi acest program?",
              body: `${capitalize(formatDayLong(service.date))}, ora ${service.time}.${taken ? ` Cele ${taken} persoane programate vor fi scoase din program.` : ""} Acțiunea nu poate fi anulată.`,
              confirmLabel: "Da, șterge programul",
              danger: true,
            }}
          >
            <input type="hidden" name="serviceId" value={service.id} />
            <SubmitButton variant="danger-outline" size="sm">Șterge</SubmitButton>
          </ActionForm>
        }
      >
        <ActionForm action={updateService} feedback="inline" className="grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
          <input type="hidden" name="serviceId" value={service.id} />
          <div>
            <label htmlFor={`d-${service.id}`} className="label">Data</label>
            <input id={`d-${service.id}`} type="date" name="date" defaultValue={service.date} required className="input" />
          </div>
          <div>
            <label htmlFor={`t-${service.id}`} className="label">Ora</label>
            <input id={`t-${service.id}`} type="time" name="time" defaultValue={service.time} required className="input" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={`n-${service.id}`} className="label">Notă</label>
            <input id={`n-${service.id}`} name="note" defaultValue={service.note ?? ""} className="input" />
          </div>
          <SubmitButton variant="secondary" className="sm:col-span-2 sm:justify-self-start">Salvează</SubmitButton>
        </ActionForm>
      </Expandable>

      <div className="mt-3 space-y-2">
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

// ---------- Program implicit ----------

function RuleSwitch({ name, checked, label }: { name: SignUpRule; checked: boolean; label: string }) {
  return (
    <ActionForm action={setSignUpRule}>
      <input type="hidden" name="key" value={name} />
      <input type="hidden" name="value" value={checked ? "0" : "1"} />
      <SwitchButton checked={checked} label={label} />
    </ActionForm>
  );
}

function TemplateTab({ settings }: { settings: AppSettings }) {
  return (
    <>
      <section className="card">
        <h3 className="mb-1 font-bold text-slate-900">Reguli de înscriere</h3>
        <div className="divide-y divide-slate-100">
          <RuleSwitch name="positionRotation" checked={settings.positionRotation} label="Rotație poziții" />
          <RuleSwitch name="monthLimit" checked={settings.monthLimit} label="Limită lunară" />
        </div>
      </section>
      <section className="card">
        <h3 className="mb-1 font-bold text-slate-900">Program implicit pentru lunile noi</h3>
        <p className="mb-4 text-sm text-slate-600">
          Scrie orele pentru fiecare zi, separate prin virgulă (ex: 10:00, 17:00). Lasă gol zilele fără program. Se aplică doar lunilor
          care nu au fost încă deschise; programele existente le modifici din tabul <b>Programări</b>.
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
    </>
  );
}
