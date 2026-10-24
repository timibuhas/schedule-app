import { LogOut } from "lucide-react";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import type { SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { DesktopNav, MobileTabBar } from "./NavLinks";

export async function Nav({ user }: { user: SessionUser }) {
  const isAdmin = user.role === "ADMIN";
  // Admins see how many registrations wait for approval (replaces the old SMS alert).
  const pending = isAdmin ? await db.user.count({ where: { status: "PENDING" } }) : 0;
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex min-h-14 max-w-5xl items-center gap-3 px-4">
          <Link href={isAdmin ? "/admin/program" : "/app"} className="text-lg font-bold tracking-tight text-slate-900">
            Geneza <span className="text-brand-700">Live</span>
          </Link>
          {isAdmin && <span className="badge bg-brand-100 text-brand-800">Administrator</span>}
          <div className="flex-1 sm:flex-none" />
          <DesktopNav isAdmin={isAdmin} pending={pending} />
          <div className="flex items-center gap-2 sm:ml-auto">
            <span className="hidden text-sm text-slate-600 md:inline">{user.name}</span>
            <form action={logout}>
              <button className="btn btn-ghost btn-sm" aria-label="Ieșire din cont">
                <LogOut className="size-4" aria-hidden />
                <span className="hidden sm:inline">Ieșire</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <MobileTabBar isAdmin={isAdmin} pending={pending} />
    </>
  );
}

/** Shared page shell for logged-in areas (leaves room for the mobile tab bar). */
export function AppShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  return (
    <>
      <Nav user={user} />
      <main className="mx-auto max-w-5xl space-y-5 px-4 pt-5 pb-28 sm:pb-12">{children}</main>
    </>
  );
}
