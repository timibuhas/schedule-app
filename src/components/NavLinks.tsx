"use client";

import { BarChart3, CalendarDays, ClipboardList, MessageSquare, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const MEMBER_LINKS = [
  { href: "/app", label: "Program", Icon: CalendarDays },
  { href: "/app/turele-mele", label: "Turele mele", Icon: ClipboardList },
  { href: "/app/profil", label: "Profil", Icon: UserRound },
];

// Admins only manage the schedule; they never take shifts.
const ADMIN_LINKS = [
  { href: "/admin/program", label: "Program", Icon: CalendarDays },
  { href: "/admin/membri", label: "Membri", Icon: Users },
  { href: "/admin/statistici", label: "Statistici", Icon: BarChart3 },
  { href: "/admin/sms", label: "SMS", Icon: MessageSquare },
  { href: "/app/profil", label: "Profil", Icon: UserRound },
];

function useLinks(isAdmin: boolean) {
  const pathname = usePathname();
  const links = isAdmin ? ADMIN_LINKS : MEMBER_LINKS;
  // Longest matching prefix wins, so "/app" isn't active on "/app/profil".
  const active = links
    .filter((l) => pathname === l.href || pathname.startsWith(`${l.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return { links, active };
}

/** Red counter (e.g. accounts waiting for approval) shown next to the Membri link. */
function Counter({ href, pending }: { href: string; pending: number }) {
  if (href !== "/admin/membri" || !pending) return null;
  return (
    <span className="rounded-full bg-red-600 px-1.5 text-[11px] leading-5 font-bold text-white" aria-label={`${pending} în așteptare`}>
      {pending}
    </span>
  );
}

export function DesktopNav({ isAdmin, pending = 0 }: { isAdmin: boolean; pending?: number }) {
  const { links, active } = useLinks(isAdmin);
  return (
    <nav aria-label="Meniu" className="hidden items-center gap-1 sm:flex">
      {links.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={href === active ? "page" : undefined}
          className={`flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition ${
            href === active ? "bg-brand-50 text-brand-800" : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          <Icon className="size-4" aria-hidden />
          {label}
          <Counter href={href} pending={pending} />
        </Link>
      ))}
    </nav>
  );
}

export function MobileTabBar({ isAdmin, pending = 0 }: { isAdmin: boolean; pending?: number }) {
  const { links, active } = useLinks(isAdmin);
  return (
    <nav
      aria-label="Meniu"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
    >
      <ul className="flex">
        {links.map(({ href, label, Icon }) => (
          <li key={href} className="flex-1">
            <Link
              href={href}
              aria-current={href === active ? "page" : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
                href === active ? "text-brand-700" : "text-slate-600"
              }`}
            >
              <span className="relative">
                <Icon className={`size-6 ${href === active ? "stroke-[2.5]" : ""}`} aria-hidden />
                <span className="absolute -top-1.5 -right-3">
                  <Counter href={href} pending={pending} />
                </span>
              </span>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
