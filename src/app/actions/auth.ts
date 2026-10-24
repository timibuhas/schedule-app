"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/action-state";
import { createSession, destroySession } from "@/lib/auth";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";

export async function register(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (name.length < 3 || name.length > 60) return { error: "Introdu numele complet (3–60 caractere)." };
  if (!phone) return { error: "Număr de telefon invalid. Exemplu: 0722 123 456." };
  if (password.length < 6) return { error: "Parola trebuie să aibă minim 6 caractere." };
  if (password !== confirm) return { error: "Parolele nu coincid." };
  if (await db.user.findUnique({ where: { phone } })) return { error: "Există deja un cont cu acest număr de telefon." };

  // The very first account becomes the administrator.
  const isFirst = (await db.user.count()) === 0;
  await db.user.create({
    data: {
      name,
      phone,
      passwordHash: await bcrypt.hash(password, 10),
      role: isFirst ? "ADMIN" : "MEMBER",
      status: isFirst ? "ACTIVE" : "PENDING",
    },
  });
  redirect(`/autentificare?inregistrat=${isFirst ? "admin" : "1"}`);
}

export async function login(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  const password = String(formData.get("password") ?? "");
  const user = phone ? await db.user.findUnique({ where: { phone } }) : null;

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return { error: "Telefon sau parolă greșită." };
  }
  if (user.status === "PENDING") return { error: "Contul tău așteaptă aprobarea unui administrator." };
  if (user.status === "INACTIVE") return { error: "Contul tău a fost dezactivat. Contactează un administrator." };

  await createSession(user.id);
  redirect(user.role === "ADMIN" ? "/admin/program" : "/app");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/autentificare");
}
