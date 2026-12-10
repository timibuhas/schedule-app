# Geneza Live

Aplicație web pentru programarea echipei de producție live a bisericii. Fiecare program are 4 poziții (Camera față, Camera mijloc, Camera spate, Live). Membrii se înscriu singuri, după reguli de echitate calculate automat, iar administratorul aprobă conturile, editează programul și primește alerte. Reamintirile se trimit prin SMS.

## Stack

| Zonă | Tehnologie |
|---|---|
| Aplicație | Next.js 15 (App Router, Server Actions), React 19, TypeScript |
| Date | PostgreSQL (Neon), Prisma 6 |
| Autentificare | JWT HS256 (`jose`) în cookie `httpOnly`, parole `bcryptjs` |
| UI | Tailwind CSS 4, `lucide-react` |
| SMS | STPS.Message, job zilnic prin Vercel Cron |
| Găzduire | Vercel (`fra1`), deploy automat la push pe `main` |

## Funcționare

- **Programe:** generate lunar din programul implicit (duminica 10:00 și 17:00). Administratorul le poate adăuga, modifica sau șterge.
- **Vizibilitate:** membrii văd luna curentă. Lunile următoare apar doar când administratorul le face vizibile.
- **Cote:** pentru `T` poziții și `n` membri, fiecare are minim `⌊T/n⌋` și maxim `⌈T/n⌉` ture. Live doar pentru membrii desemnați, împărțit egal între ei și niciodată doar Live.
- **Reguli opționale:** *Rotație poziții* (camerele pe rând, Live și camere în mod egal) și *Limită lunară*, din Program → Program implicit.
- **Completare automată:** ocupă pozițiile libere echilibrat, ținând cont de istoricul pe 6 luni.
- **Conturi:** înregistrare cu nume de utilizator, activare după aprobarea administratorului. Un singur administrator, care nu ia ture.

## Notificări SMS

Job-ul `/api/cron/daily` rulează zilnic la 07:00 UTC, protejat de `CRON_SECRET`. Se pornește din Admin → SMS.

| Mesaj | Când |
|---|---|
| Reamintire | cu 2 zile înainte de program (opțional și cu 1 zi) |
| Avertizare ture lipsă | pe 3, 10, 17 (luna curentă) și pe 20, 27 (luna următoare, dacă e vizibilă) |
| Alertă admin | cu 3 zile înainte, dacă mai sunt poziții libere |

Fiecare mesaj are o cheie unică în `SmsLog`, deci nu se trimite de două ori.

## Configurare

| Variabilă | Rol |
|---|---|
| `DATABASE_URL`, `DIRECT_URL` | conexiunea Postgres (pooled / directă) |
| `SESSION_SECRET` | semnarea sesiunilor, minim 32 de caractere |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | administratorul creat la primul deploy |
| `CRON_SECRET` | protejează job-ul zilnic |
| `STPS_MESSAGE_TOKEN`, `STPS_MESSAGE_URL` | serviciul SMS |
| `STPS_CLIENT_KEY` | trece de verificarea Cloudflare (antet `x-stps-client`) |

Model: [`.env.example`](.env.example).

## Deploy

`git push` pe `main` → Vercel rulează `prisma migrate deploy`, creează administratorul (dacă nu există) și construiește aplicația. Setează variabilele în Vercel înainte de push; o variabilă schimbată ulterior cere **Redeploy**.

## Rulare locală

```bash
npm install
cp .env.example .env
docker run -d --name program-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=program -p 5433:5432 postgres:16-alpine
npx prisma migrate dev
npm run db:seed
npm run dev        # http://localhost:3000
npm test           # teste unitare (Vitest)
```
