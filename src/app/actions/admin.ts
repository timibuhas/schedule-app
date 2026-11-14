"use server";

import bcrypt from "bcryptjs";
import { Prisma, type Position, type UserStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { requireAdmin } from "@/lib/auth";
import { autofill } from "@/lib/autofill";
import { addMonths, formatDayLong, fromDayKey, isValidMonthKey, monthKeyOf, monthLabel, RO_WEEKDAYS, todayKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { readProfileFields } from "@/lib/profile";
import { POSITION_LABELS, POSITIONS } from "@/lib/positions";
import { ensureMonth, getMonthData, getRoleHistory } from "@/lib/schedule";
import { sendSms } from "@/lib/notifications";
import { normalizePhone } from "@/lib/phone";
import { setMonthVisible, setSetting, setTemplate, type BooleanSetting, type SignUpRule } from "@/lib/settings";
import { normalizeTime, parseTimes, type TemplateSlot } from "@/lib/template";

function revalidateAll() {
  revalidatePath("/app", "layout");
  revalidatePath("/admin", "layout");
}

// ---------- Members ----------

/** Member-management actions only ever touch member accounts, never the admin account. */
async function findMember(formData: FormData) {
  return db.user.findFirst({ where: { id: String(formData.get("userId")), role: "MEMBER" } });
}

export async function setMemberStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const status = String(formData.get("status")) as UserStatus;
  if (!["ACTIVE", "INACTIVE"].includes(status)) return { error: "Stare invalidă." };
  const member = await findMember(formData);
  if (!member) return { error: "Membrul nu a fost găsit." };
  const userId = member.id;

  await db.user.update({ where: { id: userId }, data: { status } });
  if (status === "INACTIVE") {
    // Free their future slots so others can take them.
    await db.assignment.deleteMany({ where: { userId, service: { date: { gte: fromDayKey(todayKey()) } } } });
  }
  revalidateAll();
  return { ok: status === "ACTIVE" ? "Membru activat." : "Membru dezactivat; turele viitoare au fost eliberate." };
}

export async function rejectMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  await db.user.deleteMany({ where: { id: String(formData.get("userId")), status: "PENDING", role: "MEMBER" } });
  revalidateAll();
  return { ok: "Cerere respinsă." };
}

/** Permanently deletes a member together with all their shifts (past ones too, so statistics change). */
export async function deleteMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const member = await findMember(formData);
  if (!member) return { error: "Membrul nu a fost găsit." };
  // Assignments are removed by the database (onDelete: Cascade).
  await db.user.delete({ where: { id: member.id } });
  revalidateAll();
  return { ok: `${member.name} a fost șters definitiv.` };
}

export async function setCanDirect(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const member = await findMember(formData);
  if (!member) return { error: "Membrul nu a fost găsit." };
  const userId = member.id;
  const canDirect = formData.get("canDirect") === "1";
  const user = await db.user.update({ where: { id: userId }, data: { canDirect } });
  let freed = 0;
  if (!canDirect) {
    // Free their future Live shifts so a Live-capable member can take them.
    const res = await db.assignment.deleteMany({
      where: { userId, position: "DIRECTOR", service: { date: { gte: fromDayKey(todayKey()) } } },
    });
    freed = res.count;
  }
  revalidateAll();
  return {
    ok: canDirect
      ? `${user.name} poate fi acum pe poziția Live.`
      : `${user.name} va sta doar la camere.${freed ? ` ${freed} ture Live viitoare au fost eliberate.` : ""}`,
  };
}

export async function resetPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const password = String(formData.get("password") ?? "");
  if (password.length < 6) return { error: "Parola trebuie să aibă minim 6 caractere." };
  const member = await findMember(formData);
  if (!member) return { error: "Membrul nu a fost găsit. Parola ta o schimbi din Profil." };
  await db.user.update({
    where: { id: member.id },
    data: { passwordHash: await bcrypt.hash(password, 10) },
  });
  return { ok: "Parola a fost resetată. Comunic-o membrului." };
}

export async function addMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const password = String(formData.get("password") ?? "");
  const fields = await readProfileFields(formData, { phoneRequired: false });
  if ("error" in fields) return fields;
  if (password.length < 6) return { error: "Parola trebuie să aibă minim 6 caractere." };
  await db.user.create({ data: { ...fields, passwordHash: await bcrypt.hash(password, 10), status: "ACTIVE" } });
  revalidateAll();
  return { ok: `${fields.name} a fost adăugat. Se autentifică cu „${fields.username}”.` };
}

/** Admin edits a member's name, username and phone (the admin's own details are edited in Profil). */
export async function updateMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const member = await findMember(formData);
  if (!member) return { error: "Membrul nu a fost găsit." };
  const fields = await readProfileFields(formData, { phoneRequired: false, currentUserId: member.id });
  if ("error" in fields) return fields;
  await db.user.update({ where: { id: member.id }, data: fields });
  revalidateAll();
  return { ok: `Datele lui ${fields.name} au fost salvate.` };
}

// ---------- Schedule ----------

export async function assignSlot(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const serviceId = String(formData.get("serviceId"));
  const position = String(formData.get("position")) as Position;
  const userId = String(formData.get("userId") ?? "");
  if (!POSITIONS.includes(position)) return { error: "Poziție invalidă." };
  if (userId) {
    const member = await db.user.findFirst({ where: { id: userId, role: "MEMBER", status: "ACTIVE" } });
    if (!member) return { error: "Doar membrii activi pot fi programați (nu administratorii)." };
    if (position === "DIRECTOR" && !member.canDirect) {
      return { error: `${member.name} nu poate fi pe poziția Live. Activează opțiunea din pagina Membri.` };
    }
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.assignment.deleteMany({ where: { serviceId, position } });
      if (userId) {
        // Moving someone within the same programme: drop their old position first.
        await tx.assignment.deleteMany({ where: { serviceId, userId } });
        await tx.assignment.create({ data: { serviceId, position, userId, byAdmin: true } });
      }
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "Conflict: poziția a fost modificată între timp. Reîncarcă pagina." };
    }
    throw err;
  }
  revalidateAll();
  if (!userId) return { ok: `${POSITION_LABELS[position]}: poziție eliberată.` };
  const user = await db.user.findUnique({ where: { id: userId }, select: { name: true } });
  return { ok: `Salvat: ${user?.name} → ${POSITION_LABELS[position]}.` };
}

function readService(formData: FormData): { date: string; time: string; note: string | null } | string {
  const date = String(formData.get("date") ?? "");
  const time = normalizeTime(String(formData.get("time") ?? ""));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Dată invalidă.";
  if (!time) return "Oră invalidă (ex: 10:00).";
  return { date, time, note: String(formData.get("note") ?? "").trim().slice(0, 200) || null };
}

function isUniqueError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

export async function addService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const input = readService(formData);
  if (typeof input === "string") return { error: input };
  if (input.date < todayKey()) return { error: "Nu poți adăuga programe în trecut." };
  await ensureMonth(monthKeyOf(input.date));
  try {
    await db.service.create({ data: { date: fromDayKey(input.date), time: input.time, note: input.note } });
  } catch (err) {
    if (isUniqueError(err)) return { error: "Există deja un program în acea zi la acea oră." };
    throw err;
  }
  revalidateAll();
  return { ok: `Program adăugat: ${formatDayLong(input.date)}, ora ${input.time}.` };
}

export async function updateService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const input = readService(formData);
  if (typeof input === "string") return { error: input };
  try {
    await db.service.update({
      where: { id: String(formData.get("serviceId")) },
      data: { date: fromDayKey(input.date), time: input.time, note: input.note },
    });
  } catch (err) {
    if (isUniqueError(err)) return { error: "Există deja un program în acea zi la acea oră." };
    throw err;
  }
  revalidateAll();
  return { ok: "Salvat." };
}

export async function deleteService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  await db.service.deleteMany({ where: { id: String(formData.get("serviceId")) } });
  revalidateAll();
  return { ok: "Program șters." };
}

export async function saveTemplate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const template: TemplateSlot[] = [];
  for (let weekday = 0; weekday < 7; weekday++) {
    const times = parseTimes(String(formData.get(`day${weekday}`) ?? ""));
    if (!times) return { error: `Ore invalide pentru ${RO_WEEKDAYS[weekday]}. Folosește formatul 10:00, 17:00.` };
    template.push(...times.map((time) => ({ weekday, time })));
  }
  await setTemplate(template);
  revalidatePath("/admin/program");
  return { ok: "Programul implicit a fost salvat. Se aplică lunilor care nu au fost încă generate." };
}

/** Shows a month to members (they can see it and sign up) or hides it. */
export async function setMonthVisibility(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const month = String(formData.get("month") ?? "");
  const visible = formData.get("visible") === "1";
  if (!isValidMonthKey(month)) return { error: "Lună invalidă." };
  if (month < monthKeyOf(todayKey())) return { error: "Lunile trecute nu pot fi afișate membrilor." };
  if (visible) await ensureMonth(month);
  await setMonthVisible(month, visible);
  revalidateAll();
  return { ok: visible ? `${monthLabel(month)} este vizibilă pentru membri.` : `${monthLabel(month)} este ascunsă membrilor.` };
}

export async function autofillMonth(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const monthKey = String(formData.get("month"));
  if (!isValidMonthKey(monthKey)) return { error: "Lună invalidă." };

  const today = todayKey();
  const month = await getMonthData(monthKey);
  const slots = month.services
    .filter((s) => s.date >= today)
    .flatMap((s) =>
      s.slots.filter((x) => !x.assignment).map((x) => ({ serviceId: s.id, date: s.date, time: s.time, position: x.position })),
    );
  if (!slots.length) return { ok: "Nu există poziții libere în viitor pentru această lună." };

  const serviceMembers: Record<string, string[]> = {};
  const dayLoad: Record<string, number> = {};
  for (const s of month.services) {
    serviceMembers[s.id] = s.slots.flatMap((x) => (x.assignment ? [x.assignment.userId] : []));
    for (const id of serviceMembers[s.id]) dayLoad[`${s.date}|${id}`] = (dayLoad[`${s.date}|${id}`] ?? 0) + 1;
  }
  const history = await getRoleHistory(fromDayKey(`${addMonths(monthKey, -6)}-01`), fromDayKey(`${monthKey}-01`));

  const results = autofill({
    slots,
    memberIds: month.members.map((m) => m.id),
    directorIds: month.members.filter((m) => m.canDirect).map((m) => m.id),
    counts: month.counts,
    serviceMembers,
    dayLoad,
    history,
    quota: month.quota,
  });
  const created = await db.assignment.createMany({
    data: results.map((r) => ({ ...r, byAdmin: true })),
    skipDuplicates: true,
  });
  revalidateAll();
  const left = slots.length - created.count;
  return { ok: `Au fost completate ${created.count} poziții.${left ? ` ${left} au rămas libere (membri insuficienți).` : ""}` };
}

/** Removes future admin-made assignments of a month (undo for auto-fill). Self sign-ups are kept. */
export async function clearMonth(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const monthKey = String(formData.get("month"));
  if (!isValidMonthKey(monthKey)) return { error: "Lună invalidă." };
  const today = todayKey();
  const from = `${monthKey}-01` > today ? `${monthKey}-01` : today;
  const res = await db.assignment.deleteMany({
    where: { byAdmin: true, service: { date: { gte: fromDayKey(from), lt: fromDayKey(`${addMonths(monthKey, 1)}-01`) } } },
  });
  revalidateAll();
  return { ok: `Au fost șterse ${res.count} alocări făcute de administrator (doar viitoare).` };
}


const SIGN_UP_RULES: Record<SignUpRule, string> = { positionRotation: "Rotație poziții", monthLimit: "Limită lunară" };

export async function setSignUpRule(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const key = String(formData.get("key")) as SignUpRule;
  if (!(key in SIGN_UP_RULES)) return { error: "Setare invalidă." };
  const on = formData.get("value") === "1";
  await setSetting(key, on);
  revalidateAll();
  return { ok: `${SIGN_UP_RULES[key]}: ${on ? "pornită" : "oprită"}.` };
}

// ---------- SMS ----------

export async function toggleSmsSetting(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const key = String(formData.get("key")) as BooleanSetting;
  if (!["smsEnabled", "reminderDayBefore"].includes(key)) return { error: "Setare invalidă." };
  const on = formData.get("value") === "1";
  await setSetting(key, on);
  revalidatePath("/admin/sms");
  return { ok: key === "smsEnabled" ? (on ? "SMS-urile automate sunt pornite." : "SMS-urile automate sunt oprite.") : "Setare salvată." };
}

export async function sendTestSms(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  if (!phone) return { error: "Număr de telefon invalid (ex: 0722 123 456)." };
  const res = await sendSms({
    type: "TEST",
    userId: null,
    name: admin.name,
    phone,
    message: "Test SMS de la Geneza Live. Totul functioneaza!",
    dedupeKey: null,
  });
  revalidatePath("/admin/sms");
  return res.status === "trimis" ? { ok: "SMS trimis către serviciul de SMS." } : { error: `Trimitere eșuată: ${res.response ?? ""}` };
}
