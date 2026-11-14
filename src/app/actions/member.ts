"use server";

import bcrypt from "bcryptjs";
import { Prisma, type Position } from "@prisma/client";
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { dayKey, monthKeyOf, todayKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { readProfileFields } from "@/lib/profile";
import { POSITIONS } from "@/lib/positions";
import { emptyCount, signUpBlockReason } from "@/lib/quota";
import { freeLiveSlots, getMonthData, isMonthVisible } from "@/lib/schedule";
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
  const { monthVisibility, positionRotation, monthLimit } = await getSettings();
  if (!isMonthVisible(monthKeyOf(date), today, monthVisibility)) {
    return { error: "Înscrierile pentru această lună nu sunt încă deschise." };
  }

  const month = await getMonthData(monthKeyOf(date));
  const freeLive = freeLiveSlots(month.services, user.id, today);
  const reason = signUpBlockReason(month.counts[user.id] ?? emptyCount(), position, month.quota, user.canDirect, {
    freeLive,
    rotation: positionRotation,
    monthLimit,
  });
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
  if (dayKey(assignment.service.date) < todayKey()) return { error: "Programul a trecut deja." };
  await db.assignment.delete({ where: { id: assignment.id } });
  revalidateSchedule();
  return { ok: "Te-ai retras din tură." };
}

export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  // Phone stays optional here: clearing it is how a member opts out of SMS.
  const fields = await readProfileFields(formData, { phoneRequired: false, currentUserId: user.id });
  if ("error" in fields) return fields;
  await db.user.update({ where: { id: user.id }, data: fields });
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

