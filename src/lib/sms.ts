import { localPhone } from "./phone";

export interface SmsResult {
  ok: boolean;
  response: string;
}

export interface SmsProvider {
  name: string;
  /** False when no real provider is configured (messages are only logged) */
  configured: boolean;
  send(phone: string, message: string): Promise<SmsResult>;
}

/** Diacritics make an SMS Unicode (70 chars instead of 160) and double the cost, so strip them. */
export function toGsm(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[„”“]/g, '"')
    .replace(/[–—]/g, "-"); // dashes aren't in the basic SMS alphabet either
}

/**
 * STPS.Message: a self-hosted service that sends through a USB modem on a Digi SIM.
 * Token from its admin panel (Applications → Generate token). API: POST /message.
 * It wants 07XXXXXXXX numbers and waits up to 30 s; "queued" messages are still sent later.
 */
class StpsMessageProvider implements SmsProvider {
  name = "STPS.Message (modem Digi)";
  configured = true;
  constructor(private token: string, private baseUrl: string, private clientKey?: string) {}

  async send(phone: string, message: string): Promise<SmsResult> {
    try {
      const res = await fetch(`${this.baseUrl}/message`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
          "User-Agent": "GenezaLive/1.0",
          // Cloudflare lets requests with this key past its bot check (Vercel is a datacenter); the service ignores it.
          ...(this.clientKey ? { "x-stps-client": this.clientKey } : {}),
        },
        body: JSON.stringify({ to: localPhone(phone), text: toGsm(message) }),
        cache: "no-store",
      });
      let body = (await res.text()).trim();
      // An HTML page instead of JSON means Cloudflare blocked the request before it reached the service.
      if (body.startsWith("<")) {
        body = /Just a moment|challenge/i.test(body)
          ? `blocat de verificarea anti-bot Cloudflare (cheie client ${this.clientKey ? "trimisă" : "LIPSĂ"})`
          : "răspuns HTML neașteptat (probabil Cloudflare)";
        // The Ray ID lets the Cloudflare admin find this request in Security → Events and see what blocked it.
        const ray = res.headers.get("cf-ray");
        if (ray) body += `. Cloudflare Ray ID: ${ray}`;
      }
      // 200 = sent, 202 = still queued (will be sent, don't retry); 207/502 = failed.
      return { ok: res.status === 200 || res.status === 202, response: `HTTP ${res.status} ${body}`.slice(0, 500) };
    } catch (err) {
      return { ok: false, response: `Eroare rețea: ${(err as Error).message}` };
    }
  }
}

class ConsoleSmsProvider implements SmsProvider {
  name = "Consolă (SMS neconfigurat)";
  configured = false;
  async send(phone: string, message: string): Promise<SmsResult> {
    console.log(`[SMS → ${phone}] ${toGsm(message)}`);
    return { ok: true, response: "console" };
  }
}

/** STPS.Message if configured, else messages are only printed to the server log. */
export function getSmsProvider(): SmsProvider {
  const { STPS_MESSAGE_TOKEN, STPS_MESSAGE_URL, STPS_CLIENT_KEY } = process.env;
  if (!STPS_MESSAGE_TOKEN) return new ConsoleSmsProvider();
  // Accept the base URL with or without the trailing "/message".
  const baseUrl = (STPS_MESSAGE_URL || "https://message.data-stream-production.com").replace(/\/+$/, "").replace(/\/message$/, "");
  return new StpsMessageProvider(STPS_MESSAGE_TOKEN.trim(), baseUrl, clean(STPS_CLIENT_KEY));
}

/** Env values pasted into a dashboard sometimes keep their quotes or a trailing space. */
function clean(value: string | undefined): string | undefined {
  return value?.trim().replace(/^["']|["']$/g, "") || undefined;
}

/** For the admin SMS page: whether the Cloudflare client key is set, and a fingerprint to compare. */
export function clientKeyHint(): string | null {
  const key = clean(process.env.STPS_CLIENT_KEY);
  return key ? `${key.slice(0, 4)}…${key.slice(-4)} (${key.length} caractere)` : null;
}
