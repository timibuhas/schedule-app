import { db } from "./db";
import { normalizePhone } from "./phone";
import { normalizeUsername, USERNAME_RULES } from "./username";

export interface ProfileFields {
  name: string;
  username: string;
  phone: string | null;
}

/**
 * Reads and validates name, username and phone from a form (registration, Profil, admin edits).
 * `currentUserId` is the account being edited, so its own username/phone don't count as taken.
 * Returns the cleaned values, or an error message in Romanian.
 */
export async function readProfileFields(
  formData: FormData,
  { phoneRequired, currentUserId }: { phoneRequired: boolean; currentUserId?: string },
): Promise<ProfileFields | { error: string }> {
  const name = String(formData.get("name") ?? "").trim();
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const rawPhone = String(formData.get("phone") ?? "").trim();
  const phone = rawPhone ? normalizePhone(rawPhone) : null;

  if (name.length < 3 || name.length > 60) return { error: "Introdu numele complet (3–60 caractere)." };
  if (!username) return { error: `Nume de utilizator invalid. ${USERNAME_RULES}` };
  if (rawPhone && !phone) return { error: "Număr de telefon invalid. Exemplu: 0722 123 456." };
  if (phoneRequired && !phone) return { error: "Introdu numărul de telefon (pentru reamintiri prin SMS)." };

  const [byUsername, byPhone] = await Promise.all([
    db.user.findUnique({ where: { username }, select: { id: true } }),
    phone ? db.user.findUnique({ where: { phone }, select: { id: true } }) : null,
  ]);
  if (byUsername && byUsername.id !== currentUserId) return { error: "Numele de utilizator este deja folosit. Alege altul." };
  if (byPhone && byPhone.id !== currentUserId) return { error: "Numărul de telefon este folosit de alt cont." };

  return { name, username, phone };
}
