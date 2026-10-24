import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { normalizeUsername, USERNAME_RULES } from "../src/lib/username";

const db = new PrismaClient();

/**
 * Creates the administrator from ADMIN_* env vars. Runs on every deploy (vercel-build), so it is
 * a no-op when an admin already exists (there is only ever one) or when the variables are not set.
 */
async function main() {
  const existing = await db.user.findFirst({ where: { role: "ADMIN" } });
  if (existing) {
    console.log(`Administrator existent: ${existing.name} (utilizator: ${existing.username}) – nimic de făcut.`);
    return;
  }

  const username = normalizeUsername(process.env.ADMIN_USERNAME ?? "admin");
  const password = process.env.ADMIN_PASSWORD;
  if (!password) {
    console.log("ADMIN_PASSWORD nu este setat: primul cont înregistrat va deveni administrator.");
    return;
  }
  if (!username) {
    console.warn(`ADMIN_USERNAME „${process.env.ADMIN_USERNAME}” nu este valid (${USERNAME_RULES}). Administratorul nu a fost creat.`);
    return;
  }
  if (password.length < 6) {
    console.warn("ADMIN_PASSWORD trebuie să aibă minim 6 caractere. Administratorul nu a fost creat.");
    return;
  }

  // If this username already registered as a member, it becomes the admin (password unchanged).
  const admin = await db.user.upsert({
    where: { username },
    create: {
      name: process.env.ADMIN_NAME ?? "Administrator",
      username,
      passwordHash: await bcrypt.hash(password, 10),
      role: "ADMIN",
      status: "ACTIVE",
    },
    update: { role: "ADMIN", status: "ACTIVE" },
  });
  console.log(`Administrator creat: ${admin.name} (utilizator: ${admin.username})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
