"use server";

import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { Prisma, type Position } from "@prisma/client";
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { dayKey, monthKeyOf, todayKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { normalizeUsername, USERNAME_RULES } from "@/lib/username";
import { POSITIONS } from "@/lib/positions";
import { emptyCount, signUpBlockReason } from "@/lib/quota";
import { canWithdraw, getMonthData, memberMonths } from "@/lib/schedule";
import { getSettings } from "@/lib/settings";

function revalidateSchedule() {
  revalidatePath("/app", "layout");
  revalidatePath("/admin", "layout");
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (user.role === "ADMIN") return { error: "Administratorii doar modifică programul, nu se pot înscrie pe ture." };
  const serviceId = String(formData.get("serviceId"));
  const position = String(formData.get("position")) as Position;
  if (!POSITIONS.includes(position)) return { error: "Poziție invalidă." };

  const service = await db.service.findUnique({ where: { id: serviceId } });
  if (!service) return { error: "Programul nu mai este disponibil." };
  const date = dayKey(service.date);
  const today = todayKey();
  if (date < today) return { error: "Programul a trecut deja." };
  const { openedMonth } = await getSettings();
  if (!memberMonths(today, openedMonth).includes(monthKeyOf(date))) {
    return { error: "Înscrierile pentru această lună nu sunt încă deschise." };
  }

  const month = await getMonthData(monthKeyOf(date));
  const reason = signUpBlockReason(month.counts[user.id] ?? emptyCount(), position, month.quota, user.canDirect);
  if (reason) return { error: reason };

  try {
    await db.assignment.create({ data: { serviceId, position, userId: user.id } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const target = String(err.meta?.target ?? "");
      return {
        error: target.includes("userId")
          ? "Ești deja înscris la acest program pe altă poziție."
          : "Poziția tocmai a fost ocupată de altcineva.",
      };
    }
    throw err;
  }
  revalidateSchedule();
  return { ok: "Te-ai înscris. Mulțumim!" };
}

export async function withdraw(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const assignment = await db.assignment.findUnique({
    where: { id: String(formData.get("assignmentId")) },
    include: { service: true },
  });
  if (!assignment || assignment.userId !== user.id) return { error: "Înscrierea nu a fost găsită." };
  if (!canWithdraw(dayKey(assignment.service.date))) {
    return { error: "Nu te mai poți retrage cu mai puțin de 3 zile înainte. Vorbește cu un administrator." };
  }
  await db.assignment.delete({ where: { id: assignment.id } });
  revalidateSchedule();
  return { ok: "Te-ai retras din tură." };
}

export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const rawPhone = String(formData.get("phone") ?? "").trim();
  const phone = rawPhone ? normalizePhone(rawPhone) : null; // optional
  if (name.length < 3 || name.length > 60) return { error: "Introdu numele complet (3–60 caractere)." };
  if (!username) return { error: `Nume de utilizator invalid. ${USERNAME_RULES}` };
  if (rawPhone && !phone) return { error: "Număr de telefon invalid (ex: 0722 123 456) sau lasă câmpul gol." };
  if (username !== user.username && (await db.user.findUnique({ where: { username } }))) {
    return { error: "Numele de utilizator este deja folosit. Alege altul." };
  }
  if (phone && phone !== user.phone && (await db.user.findUnique({ where: { phone } }))) {
    return { error: "Numărul este folosit de alt cont." };
  }
  await db.user.update({ where: { id: user.id }, data: { name, username, phone } });
  revalidateSchedule();
  return { ok: "Profil actualizat." };
}

export async function changePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const current = String(formData.get("current") ?? "");
  const password = String(formData.get("password") ?? "");
  const full = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await bcrypt.compare(current, full.passwordHash))) return { error: "Parola actuală este greșită." };
  if (password.length < 6) return { error: "Parola nouă trebuie să aibă minim 6 caractere." };
  if (password !== String(formData.get("confirm") ?? "")) return { error: "Parolele nu coincid." };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(password, 10) } });
  return { ok: "Parola a fost schimbată." };
}

/** Creates (or replaces, invalidating the old one) the personal calendar feed link. */
export async function newCalendarLink(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const replacing = formData.get("replace") === "1";
  await db.user.update({ where: { id: user.id }, data: { calendarToken: randomBytes(24).toString("base64url") } });
  revalidatePath("/app", "layout");
  return { ok: replacing ? "Link nou creat. Vechiul link nu mai funcționează: adaugă din nou calendarul." : "Linkul de calendar este gata." };
}
