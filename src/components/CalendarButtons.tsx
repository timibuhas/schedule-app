"use client";

import { Mail, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { CopyButton } from "./CopyButton";

type Device = "desktop" | "ios" | "android";

const ICSX5_PLAY_STORE = "https://play.google.com/store/apps/details?id=at.bitfire.icsdroid";

/**
 * Subscribe buttons adapted to the device. Google Calendar can only add a calendar by link on a
 * computer (its phone apps ignore it), so phones get the options that actually work there.
 */
export function CalendarButtons({ httpsUrl, webcalUrl }: { httpsUrl: string; webcalUrl: string }) {
  // Detected after mount so the server-rendered HTML (desktop layout) matches the first client render.
  const [device, setDevice] = useState<Device>("desktop");
  useEffect(() => {
    const ua = navigator.userAgent;
    // iPadOS reports itself as a Mac; touch support tells them apart.
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) setDevice("ios");
    else if (/Android/.test(ua)) setDevice("android");
  }, []);

  const googleUrl = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalUrl)}`;
  const mailUrl = `mailto:?subject=${encodeURIComponent("Calendarul meu Geneza Live")}&body=${encodeURIComponent(
    `Deschide pe calculator calendar.google.com → Alte calendare → + → Din adresa URL și lipește linkul:\n\n${httpsUrl}`,
  )}`;

  if (device === "ios") {
    return (
      <div className="space-y-3">
        <a href={webcalUrl} className="btn btn-primary w-full sm:w-auto">
          <Smartphone className="size-4" aria-hidden /> Adaugă în calendarul iPhone-ului
        </a>
        <p className="text-sm text-slate-600">
          Folosești aplicația Google Calendar? Ea nu poate adăuga calendare dintr-un link. Adaugă-l o singură dată de pe calculator
          (calendar.google.com → Alte calendare → + → Din adresa URL), apoi apare automat și pe telefon.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <CopyButton text={httpsUrl} />
          <a href={mailUrl} className="btn btn-secondary">
            <Mail className="size-4" aria-hidden /> Trimite-mi linkul pe email
          </a>
        </div>
      </div>
    );
  }

  if (device === "android") {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-700">
          Aplicația Google Calendar de pe telefon nu poate adăuga calendare dintr-un link. Alege una dintre variante:
        </p>
        <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 ring-inset">
          <p className="font-semibold text-slate-900">1. De pe calculator, o singură dată (recomandat)</p>
          <p className="mt-1 text-sm text-slate-600">
            Pe calculator: calendar.google.com → Alte calendare → + → Din adresa URL → lipește linkul. Apoi apare automat și în
            aplicația de pe telefon.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <a href={mailUrl} className="btn btn-primary">
              <Mail className="size-4" aria-hidden /> Trimite-mi linkul pe email
            </a>
            <CopyButton text={httpsUrl} />
          </div>
        </div>
        <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 ring-inset">
          <p className="font-semibold text-slate-900">2. Direct pe telefon, cu aplicația gratuită ICSx⁵</p>
          <p className="mt-1 text-sm text-slate-600">Instalează ICSx⁵, apoi apasă „Abonează-te”. Turele apar în calendarul telefonului.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <a href={ICSX5_PLAY_STORE} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
              Instalează ICSx⁵
            </a>
            <a href={webcalUrl} className="btn btn-secondary">
              Abonează-te
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <a href={googleUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
        Adaugă în Google Calendar
      </a>
      <a href={webcalUrl} className="btn btn-secondary">
        Adaugă în Apple Calendar / Outlook
      </a>
      <CopyButton text={httpsUrl} />
    </div>
  );
}
