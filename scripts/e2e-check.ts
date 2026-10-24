/**
 * Local end-to-end check against a running server (npm start) and the dev DB.
 * Usage: npx tsx --env-file=.env scripts/e2e-check.ts http://localhost:3000
 * Creates 8 test members (phones 0799000001…8), exercises pages and the calendar feed.
 */
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { addMonths, monthKeyOf, monthLabel as monthLabelOf, todayKey } from "../src/lib/dates";
import { signSession } from "../src/lib/session-token";

const base = process.argv[2] ?? "http://localhost:3000";
const db = new PrismaClient();

async function get(path: string, userId?: string, headers: Record<string, string> = {}) {
  const cookie = userId ? `sesiune=${await signSession(userId)}` : "";
  const res = await fetch(base + path, { headers: { cookie, ...headers }, redirect: "manual" });
  return { status: res.status, location: res.headers.get("location"), body: await res.text() };
}

function check(label: string, ok: boolean, extra = "") {
  console.log(`${ok ? "✔" : "✘"} ${label}${extra ? ` — ${extra}` : ""}`);
  if (!ok) process.exitCode = 1;
}

async function main() {
  // This script creates test accounts: never run it against a remote (production) database.
  const dbHost = new URL(process.env.DATABASE_URL ?? "").hostname;
  if (!["localhost", "127.0.0.1"].includes(dbHost)) {
    throw new Error(`Refuz să rulez pe baza de date "${dbHost}": e2e-check creează conturi de test. Folosește o bază de date locală.`);
  }
  const hash = await bcrypt.hash("parola123", 10);
  const members = [];
  for (let i = 1; i <= 8; i++) {
    const phone = `+4079900000${i}`;
    members.push(
      await db.user.upsert({
        where: { phone },
        create: { name: `Test Membru${i}`, username: `test.membru${i}`, phone, passwordHash: hash, status: "ACTIVE" },
        update: { status: "ACTIVE" },
      }),
    );
  }
  const admin = await db.user.findFirstOrThrow({ where: { role: "ADMIN" } });
  const next = addMonths(monthKeyOf(todayKey()), 1);

  check("anonymous /app redirects to login", (await get("/app")).status === 307);
  check("login page renders", (await get("/autentificare")).body.includes("Intră în cont"));
  const member = await get(`/app?luna=${next}`, members[0].id);
  check("member sees schedule", member.status === 200 && member.body.includes("Mă înscriu") && member.body.includes("Camera față"));
  check("member sees my shifts", (await get("/app/turele-mele", members[0].id)).status === 200);
  check("member blocked from admin", (await get("/admin/program", members[0].id)).status !== 200);
  const far = await get(`/app?luna=${addMonths(next, 1)}`, members[0].id);
  check("member cannot browse months that are not open", !far.body.includes(monthLabelOf(addMonths(next, 1))));
  // With a loading skeleton the page streams, so the redirect may arrive in-page instead of as a 307.
  const adminApp = await get("/app", admin.id);
  check(
    "admin is sent from member schedule to editor",
    (adminApp.location?.includes("/admin/program") ?? false) || adminApp.body.includes("NEXT_REDIRECT;replace;/admin/program"),
  );
  const editor = await get(`/admin/program?luna=${next}&tab=programe`, admin.id);
  check("editor offers custom programmes", editor.body.includes("Adaugă program") && editor.body.includes("Program implicit"));
  const template = await get("/admin/program?tab=implicit", admin.id);
  check("default schedule tab", template.body.includes("Salvează programul implicit"));
  for (const p of ["/admin/program", "/admin/membri", "/admin/statistici", "/app/profil"]) {
    const r = await get(p, admin.id);
    check(`admin ${p}`, r.status === 200, String(r.status));
  }
  const token = randomBytes(24).toString("base64url");
  await db.user.update({ where: { id: members[0].id }, data: { calendarToken: token } });
  const feed = await get(`/calendar/${token}.ics`);
  check("member calendar feed", feed.status === 200 && feed.body.startsWith("BEGIN:VCALENDAR"));
  check("unknown calendar link is rejected", (await get("/calendar/not-a-real-token-123456.ics")).status === 404);
  check("SMS page is gone", (await get("/admin/sms", admin.id)).status === 404);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
