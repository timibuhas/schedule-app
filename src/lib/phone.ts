/** Normalizes Romanian mobile numbers to +40XXXXXXXXX. Returns null when invalid. */
export function normalizePhone(input: string): string | null {
  let p = input.replace(/[\s\-.()/]/g, "");
  if (p.startsWith("0040")) p = `+40${p.slice(4)}`;
  else if (p.startsWith("40") && p.length === 11) p = `+${p}`;
  else if (p.startsWith("0")) p = `+40${p.slice(1)}`;
  return /^\+407\d{8}$/.test(p) ? p : null;
}

/** +407XXXXXXXX -> 07XXXXXXXX (format expected by SMSLink and nicer to display) */
export function localPhone(phone: string): string {
  return phone.startsWith("+40") ? `0${phone.slice(3)}` : phone;
}
