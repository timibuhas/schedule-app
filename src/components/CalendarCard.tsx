import { CalendarPlus } from "lucide-react";
import { headers } from "next/headers";
import { newCalendarLink } from "@/app/actions/member";
import { ActionForm } from "./ActionForm";
import { CopyButton } from "./CopyButton";
import { SubmitButton } from "./SubmitButton";

/**
 * Address calendar apps must use. On Vercel this is always the production domain: per-deployment
 * URLs (e.g. schedule-9dl8vri7x-….vercel.app) sit behind Vercel's login, so Google would get a
 * login page instead of the feed. Locally it is the address the page was opened with.
 */
async function publicOrigin(): Promise<string> {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (production) return `https://${production}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Personal calendar feed: subscribe once, shifts then appear (and update) in the phone's calendar. */
export async function CalendarCard({ token, isAdmin }: { token: string | null; isAdmin: boolean }) {
  const httpsUrl = token ? `${await publicOrigin()}/calendar/${token}.ics` : "";
  const webcalUrl = httpsUrl.replace(/^https?:/, "webcal:");

  return (
    <section id="calendar" className="card">
      <h2 className="mb-1 flex items-center gap-2 font-bold text-slate-900">
        <CalendarPlus className="size-5 text-brand-700" aria-hidden /> Calendarul telefonului
      </h2>
      <p className="mb-4 text-sm text-slate-600">
        {isAdmin
          ? "Toate programele apar în calendarul tău, cu echipa și pozițiile libere. Se actualizează singur."
          : "Turele tale apar automat în calendarul telefonului, cu echipa și cu memento-uri. Când programul se schimbă, calendarul se actualizează singur."}
      </p>

      {!token ? (
        <ActionForm action={newCalendarLink}>
          <SubmitButton>Activează calendarul</SubmitButton>
        </ActionForm>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <a
              href={`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
            >
              Adaugă în Google Calendar
            </a>
            <a href={webcalUrl} className="btn btn-secondary">
              Adaugă pe iPhone / Outlook
            </a>
            <CopyButton text={httpsUrl} />
          </div>
          <details className="text-sm text-slate-700">
            <summary className="inline-flex min-h-9 cursor-pointer items-center font-semibold text-brand-800">Cum primesc memento-uri?</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li><b>iPhone:</b> după abonare, memento-urile apar singure (seara dinainte și cu 2 ore înainte).</li>
              <li>
                <b>Google Calendar:</b> Google ignoră memento-urile din calendarele abonate. Deschide Google Calendar pe calculator →
                Setări → „Geneza Live” → Notificări și adaugă, de exemplu, „1 zi înainte”.
              </li>
              <li>Google actualizează calendarele abonate o dată la câteva ore; schimbările de ultim moment pot apărea mai târziu.</li>
            </ul>
          </details>
          <div className="border-t border-slate-200 pt-4">
            <p className="mb-2 text-sm text-slate-600">Linkul este personal. Dacă l-ai trimis cuiva din greșeală, creează unul nou.</p>
            <ActionForm
              action={newCalendarLink}
              confirm={{
                title: "Creezi un link nou?",
                body: "Linkul vechi nu va mai funcționa. Va trebui să adaugi din nou calendarul pe telefon.",
                confirmLabel: "Creează link nou",
                danger: true,
              }}
            >
              <input type="hidden" name="replace" value="1" />
              <SubmitButton variant="danger-outline" size="sm">Creează un link nou</SubmitButton>
            </ActionForm>
          </div>
        </div>
      )}
    </section>
  );
}
