import Link from "next/link";
import { login } from "@/app/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import { Alert } from "@/components/Alert";
import { Field } from "@/components/Field";
import { SubmitButton } from "@/components/SubmitButton";

const NOTICES: Record<string, { kind: "success" | "info"; text: string }> = {
  "1": { kind: "success", text: "Cont creat! Vei putea intra după ce un administrator îți aprobă contul." },
  admin: { kind: "success", text: "Cont de administrator creat. Te poți autentifica." },
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const notice = params.inregistrat
    ? NOTICES[params.inregistrat]
    : params.stare
      ? { kind: "info" as const, text: "Contul tău nu este activ. Contactează un administrator." }
      : null;
  return (
    <>
      <h2 className="mb-1 text-xl font-bold">Intră în cont</h2>
      <p className="mb-5 text-sm text-slate-600">Folosește numele de utilizator ales la înregistrare.</p>
      {notice && <Alert kind={notice.kind} className="mb-4">{notice.text}</Alert>}
      <ActionForm action={login} feedback="inline" className="space-y-4">
        <Field label="Nume de utilizator" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        <Field label="Parolă" name="password" type="password" autoComplete="current-password" required />
        <SubmitButton className="w-full">Intră în cont</SubmitButton>
      </ActionForm>
      <p className="mt-4 text-sm text-slate-600">Ai uitat parola? Cere unui administrator să ți-o reseteze.</p>
      <div className="mt-5 border-t border-slate-200 pt-4 text-center text-sm text-slate-700">
        Nu ai cont?{" "}
        <Link href="/inregistrare" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
          Înregistrează-te
        </Link>
      </div>
    </>
  );
}
