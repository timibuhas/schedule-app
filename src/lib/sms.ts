import { localPhone } from "./phone";

export interface SmsResult {
  ok: boolean;
  response: string;
}

export interface SmsProvider {
  name: string;
  send(phone: string, message: string): Promise<SmsResult>;
}

/** Diacritics make an SMS Unicode (70 chars instead of 160) and double the cost, so strip them. */
export function toGsm(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[„”“]/g, '"');
}

class SmsLinkProvider implements SmsProvider {
  name = "SMSLink.ro";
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
  async send(phone: string, message: string): Promise<SmsResult> {
    console.log(`[SMS → ${phone}] ${toGsm(message)}`);
    return { ok: true, response: "console" };
  }
}

export function getSmsProvider(): SmsProvider {
  const id = process.env.SMSLINK_CONNECTION_ID;
  const pw = process.env.SMSLINK_PASSWORD;
  return id && pw ? new SmsLinkProvider(id, pw) : new ConsoleSmsProvider();
}
