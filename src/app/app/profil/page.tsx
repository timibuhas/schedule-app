import { LogOut } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { changePassword, updateProfile } from "@/app/actions/member";
import { ActionForm } from "@/components/ActionForm";
import { CalendarCard } from "@/components/CalendarCard";
import { Field } from "@/components/Field";
import { PageHeader } from "@/components/PageHeader";
import { SubmitButton } from "@/components/SubmitButton";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { localPhone } from "@/lib/phone";
import { USERNAME_RULES } from "@/lib/username";

export default async function ProfilePage() {
  const user = await requireUser();
  const { calendarToken } = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { calendarToken: true } });
  return (
    <>
      <PageHeader title="Profil" description={user.role === "ADMIN" ? "Cont de administrator" : "Cont de membru"} />
      <CalendarCard token={calendarToken} isAdmin={user.role === "ADMIN"} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card">
          <h2 className="mb-4 font-bold text-slate-900">Date personale</h2>
          <ActionForm action={updateProfile} feedback="inline" className="space-y-4">
            <Field label="Nume complet" name="name" defaultValue={user.name} autoComplete="name" required />
            <Field
              label="Nume de utilizator"
              name="username"
              defaultValue={user.username}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              hint={`Cu el intri în cont. ${USERNAME_RULES}`}
              required
            />
            <Field
              label="Telefon (opțional)"
              name="phone"
              type="tel"
              inputMode="tel"
              defaultValue={user.phone ? localPhone(user.phone) : ""}
              placeholder="07xx xxx xxx"
              hint="Doar pentru contact. Poți lăsa gol."
            />
            <SubmitButton>Salvează modificările</SubmitButton>
          </ActionForm>
        </section>
        <section className="card">
          <h2 className="mb-4 font-bold text-slate-900">Schimbă parola</h2>
          <ActionForm action={changePassword} feedback="inline" className="space-y-4" resetOnSuccess>
            <Field label="Parola actuală" name="current" type="password" autoComplete="current-password" required />
            <Field label="Parola nouă" name="password" type="password" autoComplete="new-password" hint="Minim 6 caractere." minLength={6} required />
            <Field label="Confirmă parola nouă" name="confirm" type="password" autoComplete="new-password" minLength={6} required />
            <SubmitButton>Schimbă parola</SubmitButton>
          </ActionForm>
        </section>
      </div>
      <form action={logout} className="sm:hidden">
        <button className="btn btn-secondary w-full">
          <LogOut className="size-4" aria-hidden /> Ieșire din cont
        </button>
      </form>
    </>
  );
}
