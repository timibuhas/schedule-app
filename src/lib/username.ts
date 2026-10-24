/** 3–30 characters: letters, digits, dot, underscore, hyphen. */
const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;

export const USERNAME_RULES = "3–30 caractere: litere, cifre, punct, _ sau -, fără spații.";

/** Usernames are case-insensitive: stored and compared in lowercase. Returns null when invalid. */
export function normalizeUsername(input: string): string | null {
  const u = input.trim().toLowerCase();
  return USERNAME_RE.test(u) ? u : null;
}
