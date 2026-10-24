import Link from "next/link";
import { register } from "@/app/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import { Alert } from "@/components/Alert";
import { Field } from "@/components/Field";
import { SubmitButton } from "@/components/SubmitButton";

export default function RegisterPage() {
  return (
    <>
      <h2 className="mb-1 text-xl font-bold">Înregistrare membru</h2>
      <p className="mb-4 text-sm text-slate-600">Pentru membrii echipei de producție live.</p>
      <Alert className="mb-5">După înregistrare, un administrator îți aprobă contul. Vei putea intra imediat după aprobare.</Alert>
      <ActionForm action={register} feedback="inline" className="space-y-4">
        <Field label="Nume complet" name="name" autoComplete="name" placeholder="ex: Ion Popescu" required minLength={3} maxLength={60} />
        <Field
          label="Telefon"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="07xx xxx xxx"
          hint="Cu acest număr vei intra în cont."
          required
        />
        <Field label="Parolă" name="password" type="password" autoComplete="new-password" hint="Minim 6 caractere." required minLength={6} />
        <Field label="Confirmă parola" name="confirm" type="password" autoComplete="new-password" required minLength={6} />
        <SubmitButton className="w-full">Creează cont</SubmitButton>
      </ActionForm>
      <div className="mt-5 border-t border-slate-200 pt-4 text-center text-sm text-slate-700">
        Ai deja cont?{" "}
        <Link href="/autentificare" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
          Intră în cont
        </Link>
      </div>
    </>
  );
}
