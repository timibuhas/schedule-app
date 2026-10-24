import Link from "next/link";

/** Link-based tabs (state lives in the URL, so back/forward and sharing work). */
export function Tabs({ tabs, active }: { tabs: { id: string; label: string; href: string }[]; active: string }) {
  return (
    <nav aria-label="Secțiuni" className="flex gap-1 overflow-x-auto rounded-xl bg-slate-200/60 p-1">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={t.id === active ? "page" : undefined}
          className={`flex min-h-10 flex-1 items-center justify-center rounded-lg px-2 text-sm font-semibold sm:px-3 whitespace-nowrap transition ${
            t.id === active ? "bg-white text-brand-800 shadow-sm" : "text-slate-700 hover:text-slate-900"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
