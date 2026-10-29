# Geneza Live

Aplicație web pentru programarea echipei de producție live a bisericii.

- **Program implicit**: duminica, la **10:00** și **17:00**. Administratorul poate adăuga, muta sau șterge programe (de exemplu, în decembrie doar sâmbăta la 10:00) și poate schimba programul implicit pentru lunile noi.
- **Fiecare program** are 4 poziții: **Camera față**, **Camera mijloc**, **Camera spate** și **Live**.
- **Membrii se înscriu singuri** pe pozițiile libere, doar pentru **luna curentă**. Aplicația calculează câte ture trebuie să facă fiecare (minim/maxim, inclusiv pe poziția Live), ca să fie împărțite egal.
- **Administratorii** doar modifică programul: nu se înscriu pe ture și nu intră în calculul turelor. Ei aprobă membrii noi, editează programul, completează automat pozițiile libere și văd statistici.
- **Notificări:** în aplicație (Program și Turele mele) și prin **SMS trimise de pe un telefon Android** (gratuit cu un abonament cu SMS nelimitate): reamintiri, avertizări pentru turele obligatorii și alerte pentru administrator. Se pornesc din **Admin → SMS**. Primesc SMS doar membrii care și-au trecut numărul în Profil.
- **Membri noi:** meniul **Membri** arată câte conturi așteaptă aprobarea.

## Reguli de funcționare

| Regulă | Detalii |
|---|---|
| Număr obligatoriu de ture | `(programe în lună × 4) ÷ membri`. Exemplu: 4 duminici × 2 programe, 8 membri → 4 ture fiecare, dintre care maxim 1 pe poziția Live. |
| Limită maximă | Un membru nu se poate înscrie peste maxim (ca să rămână loc și pentru ceilalți). Administratorul poate depăși limita. |
| O singură poziție pe program | Poți face ambele programe din aceeași zi, dar nu două poziții în același program. |
| Lună deschisă | Membrii văd și se înscriu doar în luna curentă. Administratorul poate deschide mai devreme luna următoare („Deschide de acum…”). La lansare, noiembrie 2026 este deschis, pentru că octombrie e aproape terminat. |
| Retragere | Membrul se poate retrage singur cu cel puțin 3 zile înainte (până joi, pentru duminică). După aceea, doar administratorul îl poate muta. |
| Membri noi | Se înregistrează cu nume, **nume de utilizator** și parolă (telefonul pentru SMS se adaugă apoi în Profil sau de către administrator) și așteaptă aprobarea unui administrator. Primul cont creat devine automat administrator. |
| Poziția Live | Doar membrii marcați de administrator („Poate fi pe poziția Live”, pagina Membri). Turele Live se împart egal între ei, iar fiecare face și camere: nu poate sta doar pe Live. Ceilalți membri stau doar la camere. |
| Rotația camerelor | Fiecare membru alternează Camera față / mijloc / spate: se poate înscrie doar la camera la care a fost cel mai rar în luna respectivă (de exemplu 2-1-1, niciodată de 4 ori aceeași). Completarea automată respectă aceeași regulă. |
| Editare membri | Administratorul poate modifica numele, numele de utilizator și telefonul oricărui membru (Membri → Gestionează). |
| Administrator | Există un singur cont de administrator (primul cont creat, sau cel creat automat la publicare din `ADMIN_USERNAME` / `ADMIN_PASSWORD`; implicit utilizatorul `admin`). Nu se înscrie pe ture; toate celelalte conturi sunt membri. |
| Programe personalizate | **Program → Adaugă program** (orice zi și oră), **Modifică data, ora sau nota**, **Șterge programul**. **Program implicit pentru lunile noi** stabilește zilele și orele pentru lunile care nu au fost încă generate. |

## Publicare online (gratuit, ~20 minute)

Ai nevoie de conturi la: **GitHub**, **Vercel** și **Neon** (toate gratuite).

### 1. Baza de date (Neon)
1. Intră pe <https://neon.tech> → *Create project* (regiune: **Frankfurt / eu-central-1**).
2. Din *Connection Details* copiază:
   - adresa **Pooled connection** → va fi `DATABASE_URL`;
   - adresa **Direct connection** (debifează „Pooled”) → va fi `DIRECT_URL`.

### 2. Codul pe GitHub
```bash
git init
git add .
git commit -m "Geneza Live"
git branch -M main
git remote add origin https://github.com/<utilizator>/geneza-live.git
git push -u origin main
```

### 3. Aplicația pe Vercel
1. <https://vercel.com/new> → importă repository-ul de pe GitHub.
2. La **Environment Variables** adaugă:

| Variabilă | Valoare |
|---|---|
| `DATABASE_URL` | adresa Pooled de la Neon |
| `DIRECT_URL` | adresa Direct de la Neon |
| `SESSION_SECRET` | un text aleatoriu de minim 32 de caractere, diferit de cel din `.env`-ul local |
| `ADMIN_USERNAME` | opțional, numele de utilizator al administratorului (implicit `admin`) |
| `ADMIN_PASSWORD` | parola administratorului; contul se creează automat la prima publicare |
| `CRON_SECRET` | text aleatoriu lung; protejează job-ul zilnic de SMS |
| `SMSGATE_USERNAME`, `SMSGATE_PASSWORD` | din aplicația de pe telefon (vezi pasul 4) |
| `SMSGATE_PASSPHRASE` | fraza de criptare, identică cu cea din aplicația de pe telefon (vezi pasul 4) |

3. *Deploy*. La fiecare publicare, tabelele din baza de date se creează sau se actualizează automat.
4. Deschide aplicația → **Înregistrează-te**. **Primul cont devine administrator** și este activ imediat.

> Poți genera secretele cu: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

### 4. SMS prin telefonul Android
1. Pe un telefon Android cu cartelă (ideal unul dedicat, cu abonament cu SMS nelimitate), instalează **SMS Gateway for Android** din Google Play sau de pe GitHub (`capcom6/android-sms-gateway`).
2. În aplicație: activează **Cloud server**, apoi **Online**. Notează **utilizatorul** și **parola** afișate.
3. **Criptare:** în setările aplicației, la criptare (encryption), introdu o **frază secretă** lungă. Aceeași frază merge în Vercel ca `SMSGATE_PASSPHRASE`. Astfel serverul sms-gate.app nu poate citi nici textul, nici numerele.
4. Setări telefon → Aplicații → SMS Gateway → Baterie → **Fără restricții**; ține telefonul la încărcat și conectat la internet.
5. În Vercel adaugă `SMSGATE_USERNAME`, `SMSGATE_PASSWORD`, `SMSGATE_PASSPHRASE` și `CRON_SECRET`, apoi **Redeploy**.
6. În aplicație: **Admin → SMS → Trimite test**. Dacă primești SMS-ul, pornește **Trimite SMS-uri automate**.

Job-ul rulează zilnic la ~09:00–10:00, ora României (Vercel Cron, `vercel.json`). Același SMS nu se trimite de două ori. Recomandat: blochează la operator SMS-urile cu suprataxă și internaționale pe cartela respectivă.

### 5. (Opțional) Domeniu propriu
Vercel → *Settings → Domains* → adaugă, de exemplu, `program.biserica-ta.ro` și urmează instrucțiunile DNS.

## Rulare locală (pentru dezvoltare)

```bash
npm install
cp .env.example .env              # completează valorile
docker run -d --name program-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=program -p 5433:5432 postgres:16-alpine
npx prisma migrate dev            # creează tabelele
npm run db:seed                   # creează administratorul din ADMIN_USERNAME / ADMIN_PASSWORD
npm run dev                       # http://localhost:3000
```

- `npm test` – teste pentru calculul turelor, rotația camerelor și completarea automată.
- `npm run check:e2e -- http://localhost:3000` – verificare a paginilor pe un server pornit (creează 8 membri de test; rulează doar pe o bază de date locală).

## Structură

```
prisma/schema.prisma        modelul de date (User, Service, Assignment, SmsLog, Setting)
src/lib/quota.ts            calculul numărului de ture
src/lib/autofill.ts         completarea automată echilibrată
src/lib/sms.ts              trimiterea SMS (telefon Android prin sms-gate.app; alternativ SMSLink)
src/lib/notifications.ts    ce SMS-uri se trimit zilnic și jurnalul lor (fără dubluri)
src/app/api/cron/daily      job-ul zilnic
src/app/app/*               paginile membrilor
src/app/admin/*             paginile administratorilor
```
