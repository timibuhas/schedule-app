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
 * An Android phone running "SMS Gateway for Android" (sms-gate.app), reached through its cloud relay.
 * Credentials are the username/password shown in the phone app (Cloud server). API: POST /messages.
 */
class SmsGateProvider implements SmsProvider {
  name = "Telefon Android (SMS Gateway)";
  configured = true;
  constructor(private username: string, private password: string, private baseUrl: string) {}

  async send(phone: string, message: string): Promise<SmsResult> {
    try {
      const res = await fetch(`${this.baseUrl}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${this.username}:${this.password}`).toString("base64")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          textMessage: { text: toGsm(message) },
          phoneNumbers: [phone],
          // If the phone is offline, give up after a day instead of sending a stale reminder later.
          ttl: 24 * 60 * 60,
        }),
        cache: "no-store",
      });
      const body = (await res.text()).trim();
      // 202 = accepted and queued for the phone (state "Pending"); the phone then sends it.
      return { ok: res.status === 202 || res.ok, response: `HTTP ${res.status} ${body}`.slice(0, 500) };
    } catch (err) {
      return { ok: false, response: `Eroare rețea: ${(err as Error).message}` };
    }
  }
}

class SmsLinkProvider implements SmsProvider {
  name = "SMSLink.ro";
  configured = true;
  constructor(private connectionId: string, private password: string) {}

  async send(phone: string, message: string): Promise<SmsResult> {
    const params = new URLSearchParams({
      connection_id: this.connectionId,
      password: this.password,
      to: localPhone(phone),
      message: toGsm(message),
    });
    try {
      const res = await fetch(`https://secure.smslink.ro/sms/gateway/communicate/index.php?${params}`, {
        cache: "no-store",
      });
      const body = (await res.text()).trim();
      return { ok: res.ok && body.startsWith("MESSAGE"), response: body.slice(0, 500) };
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

/** The phone gateway if configured, else SMSLink, else messages are only printed to the server log. */
export function getSmsProvider(): SmsProvider {
  const { SMSGATE_USERNAME, SMSGATE_PASSWORD, SMSGATE_URL, SMSLINK_CONNECTION_ID, SMSLINK_PASSWORD } = process.env;
  if (SMSGATE_USERNAME && SMSGATE_PASSWORD) {
    return new SmsGateProvider(SMSGATE_USERNAME, SMSGATE_PASSWORD, (SMSGATE_URL || "https://api.sms-gate.app/3rdparty/v1").replace(/\/$/, ""));
  }
  if (SMSLINK_CONNECTION_ID && SMSLINK_PASSWORD) return new SmsLinkProvider(SMSLINK_CONNECTION_ID, SMSLINK_PASSWORD);
  return new ConsoleSmsProvider();
}
