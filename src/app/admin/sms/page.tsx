import { CheckCircle2, MessageSquare, XCircle } from "lucide-react";
import { sendTestSms, toggleSmsSetting } from "@/app/actions/admin";
import { ActionForm } from "@/components/ActionForm";
import { Alert } from "@/components/Alert";
import { EmptyState } from "@/components/EmptyState";
import { Field } from "@/components/Field";
import { PageHeader } from "@/components/PageHeader";
import { SubmitButton } from "@/components/SubmitButton";
import { SwitchButton } from "@/components/SwitchButton";
import { requireAdmin } from "@/lib/auth";
import { TZ } from "@/lib/dates";
import { db } from "@/lib/db";
import { localPhone } from "@/lib/phone";
import { getSettings, type BooleanSetting } from "@/lib/settings";
import { getSmsProvider } from "@/lib/sms";

const TYPE_LABELS: Record<string, string> = {
  REMINDER: "Reamintire",
  WARNING: "Avertizare",
  ADMIN_ALERT: "Alertă admin",
  NEW_MEMBER: "Membru nou",
  TEST: "Test",
};

export default async function SmsPage() {
  const admin = await requireAdmin();
  const [settings, logs, members, withPhone] = await Promise.all([
    getSettings(),
    db.smsLog.findMany({ orderBy: { sentAt: "desc" }, take: 100, include: { user: { select: { name: true } } } }),
    db.user.count({ where: { role: "MEMBER", status: "ACTIVE" } }),
    db.user.count({ where: { role: "MEMBER", status: "ACTIVE", phone: { not: null } } }),
  ]);
  const provider = getSmsProvider();
  const fmt = new Intl.DateTimeFormat("ro-RO", { timeZone: TZ, dateStyle: "short", timeStyle: "short" });

  return (
    <>
      <PageHeader title="SMS" />

      {provider.configured ? (
        <Alert kind={provider.encrypted ? "success" : "warning"}>
          Trimitere prin: <b>{provider.name}</b>.{" "}
          {provider.encrypted
            ? "Mesajele și numerele sunt criptate end-to-end."
            : "Mesajele și numerele NU sunt criptate: setează SMSGATE_PASSPHRASE (aceeași frază ca în aplicația de pe telefon)."}
        </Alert>
      ) : (
        <Alert kind="warning">
          Telefonul gateway nu este conectat: SMS-urile nu ajung la nimeni. Setează <code>SMSGATE_USERNAME</code> și{" "}
          <code>SMSGATE_PASSWORD</code> (din aplicația de pe telefon) în Vercel, apoi Redeploy.
        </Alert>
      )}

      <section className="card">
        <div className="divide-y divide-slate-100">
          <Toggle
            name="smsEnabled"
            checked={settings.smsEnabled}
            label="Trimite SMS-uri automate"
            description="Zilnic, în jurul orei 10:00: reamintiri, avertizări și alerte."
          />
          <Toggle
            name="reminderDayBefore"
            checked={settings.reminderDayBefore}
            label="Reamintire și cu o zi înainte"
            description="Pe lângă reamintirea trimisă cu 2 zile înainte de program."
          />
        </div>
      </section>

      <section className="card space-y-2 text-sm text-slate-700">
        <h2 className="font-bold text-slate-900">Ce se trimite</h2>
        <p><b>Reamintire</b>: cu 2 zile înainte de program{settings.reminderDayBefore ? " și cu o zi înainte" : ""}, celor programați.</p>
        <p><b>Avertizare</b>: pe 3, 10 și 17 ale lunii (și pe 20 și 27 pentru luna următoare, dacă e vizibilă), membrilor sub numărul obligatoriu de ture.</p>
        <p><b>Alertă admin</b>: cu 3 zile înainte, dacă programul mai are poziții libere.</p>
        <p className={withPhone < members ? "font-medium text-amber-800" : ""}>
          {withPhone} din {members} membri au număr de telefon în Profil{withPhone < members ? "; ceilalți nu primesc SMS" : ""}.
        </p>
      </section>

      <section className="card">
        <h2 className="mb-3 font-bold text-slate-900">SMS de test</h2>
        <ActionForm action={sendTestSms} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="sm:w-64">
            <Field label="Telefon" name="phone" type="tel" inputMode="tel" defaultValue={admin.phone ? localPhone(admin.phone) : ""} placeholder="07xx xxx xxx" required />
          </div>
          <SubmitButton>Trimite test</SubmitButton>
        </ActionForm>
      </section>

      <section className="card">
        <h2 className="mb-3 font-bold text-slate-900">Istoric (ultimele 100)</h2>
        {logs.length === 0 ? (
          <EmptyState icon={MessageSquare} title="Niciun SMS trimis încă" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {logs.map((l) => (
              <li key={l.id} className="flex gap-3 py-3">
                {l.ok ? (
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-label="Trimis" />
                ) : (
                  <XCircle className="mt-0.5 size-5 shrink-0 text-red-600" aria-label="Eșuat" />
                )}
                <div className="min-w-0 flex-1 text-sm">
                  <p>
                    <b className="text-slate-900">{TYPE_LABELS[l.type]}</b>{" "}
                    <span className="text-slate-700">→ {l.user?.name ?? localPhone(l.phone)}</span>
                    <span className="text-slate-600"> · {fmt.format(l.sentAt)}</span>
                  </p>
                  <p className="break-words text-slate-700">{l.message}</p>
                  {!l.ok && l.response && <p className="break-words text-red-700">Eroare: {l.response}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Toggle({ name, checked, label, description }: { name: BooleanSetting; checked: boolean; label: string; description: string }) {
  return (
    <ActionForm action={toggleSmsSetting}>
      <input type="hidden" name="key" value={name} />
      <input type="hidden" name="value" value={checked ? "0" : "1"} />
      <SwitchButton checked={checked} label={label} description={description} />
    </ActionForm>
  );
}
