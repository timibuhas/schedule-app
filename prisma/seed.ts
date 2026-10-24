import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { normalizePhone } from "../src/lib/phone";

const db = new PrismaClient();

/** Creates (or promotes) the first administrator from ADMIN_* env vars. */
async function main() {
  const phone = normalizePhone(process.env.ADMIN_PHONE ?? "");
  const password = process.env.ADMIN_PASSWORD;
  if (!phone || !password) throw new Error("Setează ADMIN_PHONE (număr valid de mobil) și ADMIN_PASSWORD în .env");

  const passwordHash = await bcrypt.hash(password, 10);
  const admin = await db.user.upsert({
    where: { phone },
    create: { name: process.env.ADMIN_NAME ?? "Administrator", phone, passwordHash, role: "ADMIN", status: "ACTIVE" },
    update: { role: "ADMIN", status: "ACTIVE" },
  });
  console.log(`Administrator: ${admin.name} (${admin.phone})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
