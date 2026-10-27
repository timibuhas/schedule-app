import type { User } from "@prisma/client";
import { ChevronDown, UserPlus, Users } from "lucide-react";
import { addMember, deleteMember, rejectMember, resetPassword, setCanDirect, setMemberStatus, updateMember } from "@/app/actions/admin";
import { ActionForm } from "@/components/ActionForm";
import { EmptyState } from "@/components/EmptyState";
import { Field } from "@/components/Field";
import { PageHeader } from "@/components/PageHeader";
import { SubmitButton } from "@/components/SubmitButton";
import { SwitchButton } from "@/components/SwitchButton";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { localPhone } from "@/lib/phone";

export default async function MembersPage() {
  await requireAdmin();
  // The single admin account is managed from Profil; this page lists members only.
  const users = await db.user.findMany({ where: { role: "MEMBER" }, orderBy: { name: "asc" } });
  const pending = users.filter((u) => u.status === "PENDING");
  const members = users.filter((u) => u.status === "ACTIVE");
  const inactive = users.filter((u) => u.status === "INACTIVE");

  return (
    <>
      <PageHeader title="Membri" />

      {pending.length > 0 && (
        <section className="card border-amber-300 bg-amber-50/60">
          <h2 className="mb-3 font-bold text-slate-900">Așteaptă aprobare ({pending.length})</h2>
          <ul className="divide-y divide-amber-200">
            {pending.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <Person user={u} />
                <div className="flex gap-2">
                  <StatusButton user={u} status="ACTIVE" label="Aprobă" />
                  <ActionForm
                    action={rejectMember}
                    confirm={{
                      title: `Respingi cererea lui ${u.name}?`,
                      body: "Contul va fi șters. Persoana se poate înregistra din nou.",
                      confirmLabel: "Respinge",
                      danger: true,
                    }}
                  >
                    <input type="hidden" name="userId" value={u.id} />
                    <SubmitButton variant="danger-outline">Respinge</SubmitButton>
                  </ActionForm>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2 className="mb-1 font-bold text-slate-900">Membri ({members.length})</h2>
        {members.length === 0 ? (
          <EmptyState icon={Users} title="Niciun membru încă">
            Trimite-le colegilor linkul aplicației ca să se înregistreze, sau adaugă-i mai jos.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {members.map((u) => <ManagedRow key={u.id} user={u} />)}
          </ul>
        )}
      </section>

      {inactive.length > 0 && (
        <section className="card">
          <h2 className="mb-1 font-bold text-slate-900">Dezactivați ({inactive.length})</h2>
          <ul className="divide-y divide-slate-100">
            {inactive.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <Person user={u} />
                <div className="flex flex-wrap gap-2">
                  <StatusButton user={u} status="ACTIVE" label="Reactivează" variant="secondary" />
                  <DeleteButton user={u} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-900">
          <UserPlus className="size-5 text-brand-700" aria-hidden /> Adaugă membru
        </h2>
        <ActionForm action={addMember} feedback="inline" resetOnSuccess className="grid gap-3 sm:grid-cols-2">
          <Field label="Nume complet" name="name" required />
          <Field label="Nume de utilizator" name="username" autoCapitalize="none" spellCheck={false} placeholder="ex: ion.popescu" required />
          <Field label="Telefon (opțional)" name="phone" type="tel" inputMode="tel" placeholder="07xx xxx xxx" hint="Pentru reamintiri prin SMS." />
          <Field label="Parolă inițială" name="password" minLength={6} hint="Minim 6 caractere." required />
          <SubmitButton className="sm:col-span-2 sm:justify-self-start">Adaugă membru</SubmitButton>
        </ActionForm>
      </section>
    </>
  );
}

function Person({ user }: { user: User }) {
  return (
    <div>
      <p className="font-semibold text-slate-900">{user.name}</p>
      <p className="text-sm text-slate-600">
        @{user.username}
        {user.phone && ` · ${localPhone(user.phone)}`}
      </p>
    </div>
  );
}

/** A person row whose actions live in an expandable panel, with the dangerous one separated. */
function ManagedRow({ user }: { user: User }) {
  return (
    <li className="py-1">
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-1 hover:bg-slate-50">
          <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
            <Person user={user} />
            <span className={`badge ${user.canDirect ? "bg-brand-100 text-brand-800" : "bg-slate-100 text-slate-700"}`}>
              {user.canDirect ? "Live + camere" : "Doar camere"}
            </span>
          </div>
          <span className="flex items-center gap-1 text-sm font-semibold text-brand-800">
            Gestionează <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
          </span>
        </summary>
        <div className="mt-2 mb-3 space-y-4 rounded-xl bg-slate-50 p-4">
          <ActionForm action={updateMember} feedback="inline" className="grid gap-3 border-b border-slate-200 pb-4 sm:grid-cols-3">
            <input type="hidden" name="userId" value={user.id} />
            <Field id={`name-${user.id}`} label="Nume complet" name="name" defaultValue={user.name} required />
            <Field
              id={`username-${user.id}`}
              label="Nume de utilizator"
              name="username"
              defaultValue={user.username}
              autoCapitalize="none"
              spellCheck={false}
              required
            />
            <Field
              id={`phone-${user.id}`}
              label="Telefon"
              name="phone"
              type="tel"
              inputMode="tel"
              defaultValue={user.phone ? localPhone(user.phone) : ""}
              placeholder="fără telefon"
            />
            <SubmitButton variant="secondary" className="sm:col-span-3 sm:justify-self-start">Salvează datele</SubmitButton>
          </ActionForm>
          <ActionForm
            action={setCanDirect}
            confirm={
              user.canDirect
                ? {
                    title: `${user.name} nu mai poate fi pe Live?`,
                    body: "Turele Live viitoare ale acestei persoane vor fi eliberate. Va sta doar la camere.",
                    confirmLabel: "Da, doar camere",
                  }
                : undefined
            }
          >
            <input type="hidden" name="userId" value={user.id} />
            <input type="hidden" name="canDirect" value={user.canDirect ? "0" : "1"} />
            <SwitchButton
              checked={user.canDirect}
              label="Poate fi pe poziția Live"
              description="Împarte egal turele între Live și camere. Altfel stă doar la camere, prin rotație."
            />
          </ActionForm>
          <div>
            <label htmlFor={`pw-${user.id}`} className="label">Parolă nouă</label>
            <ActionForm action={resetPassword} resetOnSuccess className="flex flex-col gap-2 sm:flex-row">
              <input type="hidden" name="userId" value={user.id} />
              <input id={`pw-${user.id}`} name="password" minLength={6} required placeholder="minim 6 caractere" className="input sm:max-w-xs" />
              <SubmitButton variant="secondary">Resetează parola</SubmitButton>
            </ActionForm>
          </div>
          <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
            <StatusButton
              user={user}
              status="INACTIVE"
              label="Dezactivează contul"
              variant="danger-outline"
              confirm={{
                title: `Dezactivezi pe ${user.name}?`,
                body: "Persoana nu se mai poate autentifica, iar turele ei viitoare vor fi eliberate. O poți reactiva oricând.",
                confirmLabel: "Dezactivează",
                danger: true,
              }}
            />
            <DeleteButton user={user} />
          </div>
        </div>
      </details>
    </li>
  );
}

function StatusButton({ user, status, label, variant = "primary", confirm }: {
  user: User;
  status: "ACTIVE" | "INACTIVE";
  label: string;
  variant?: "primary" | "secondary" | "danger-outline";
  confirm?: { title: string; body?: string; confirmLabel: string; danger?: boolean };
}) {
  return (
    <ActionForm action={setMemberStatus} confirm={confirm}>
      <input type="hidden" name="userId" value={user.id} />
      <input type="hidden" name="status" value={status} />
      <SubmitButton variant={variant}>{label}</SubmitButton>
    </ActionForm>
  );
}

/** Permanent delete; deactivating is the reversible alternative that keeps the history. */
function DeleteButton({ user }: { user: User }) {
  return (
    <ActionForm
      action={deleteMember}
      confirm={{
        title: `Ștergi definitiv pe ${user.name}?`,
        body: "Contul și toate turele persoanei (inclusiv cele trecute) vor fi șterse și vor dispărea din statistici. Acțiunea nu poate fi anulată. Dacă vrei să păstrezi istoricul, folosește Dezactivează.",
        confirmLabel: "Șterge definitiv",
        danger: true,
      }}
    >
      <input type="hidden" name="userId" value={user.id} />
      <SubmitButton variant="danger-outline">Șterge definitiv</SubmitButton>
    </ActionForm>
  );
}
