import { createHmac, timingSafeEqual } from "node:crypto";
import { setting } from "@/server/config";
import { SITE_URL } from "@/lib/site";

/**
 * Amah Live's shared Twilio account. Businesses connect WhatsApp through it, so they never
 * need their own Meta app or tokens: each workspace is linked to one WhatsApp sender number.
 */

export const TWILIO_WEBHOOK_PATH = "/api/webhooks/twilio";
export const twilioWebhookUrl = () => `${SITE_URL}${TWILIO_WEBHOOK_PATH}`;

export interface TwilioCreds {
  sid: string;
  token: string;
}

/** Amah Live's own Twilio account (WhatsApp, managed phone numbers). */
export function platformTwilio(): TwilioCreds | null {
  const sid = setting("TWILIO_ACCOUNT_SID")?.trim();
  const token = setting("TWILIO_AUTH_TOKEN")?.trim();
  return sid && token ? { sid, token } : null;
}
const creds = platformTwilio;

export const twilioConfigured = () => Boolean(creds());
export const twilioSandboxNumber = () => normalizePhone(setting("TWILIO_WHATSAPP_SANDBOX") ?? "");

/** "+1 (415) 523-8886" or "whatsapp:+14155238886" → "+14155238886"; null when it isn't a phone number. */
export function normalizePhone(v: string): string | null {
  const digits = v.replace(/^whatsapp:/i, "").replace(/[^\d+]/g, "");
  const n = digits.startsWith("+") ? digits : digits ? `+${digits}` : "";
  return /^\+[1-9]\d{6,14}$/.test(n) ? n : null;
}

/** Calls the Twilio REST API with the given account (Amah Live's by default). */
export async function twilio<T>(url: string, init: { method?: string; form?: Record<string, string> } = {}, c: TwilioCreds | null = creds()): Promise<T> {
  if (!c) throw new Error("Twilio isn't connected.");
  const r = await fetch(url, {
    method: init.method ?? (init.form ? "POST" : "GET"),
    headers: {
      authorization: `Basic ${Buffer.from(`${c.sid}:${c.token}`).toString("base64")}`,
      ...(init.form ? { "content-type": "application/x-www-form-urlencoded" } : {}),
    },
    body: init.form ? new URLSearchParams(init.form) : undefined,
  });
  const j = (await r.json().catch(() => ({}))) as T & { message?: string; code?: number };
  if (!r.ok) throw new TwilioError(j.message ?? `Twilio error ${r.status}`, j.code);
  return j;
}

export class TwilioError extends Error {
  constructor(
    message: string,
    public code?: number,
  ) {
    super(message);
  }
}

/** Friendly text for the Twilio/WhatsApp errors agents can actually run into. */
export function twilioErrorText(code: number | string | undefined, fallback: string) {
  switch (Number(code)) {
    case 63016:
      return "WhatsApp only allows replies within 24 hours of the customer's last message. Ask them to write again, or call them.";
    case 63015:
      return "This customer hasn't joined the WhatsApp test sandbox yet.";
    case 63003:
    case 63024:
      return "This WhatsApp number can't receive messages.";
    case 63018:
    case 63038:
      return "WhatsApp's sending limit was reached. Try again in a few minutes.";
    case 21211:
      return "That phone number isn't valid.";
    default:
      return fallback;
  }
}

export async function sendTwilioWhatsApp(from: string, to: string, text: string) {
  const c = creds();
  if (!c) throw new Error("WhatsApp through Amah Live isn't set up yet.");
  return twilio<{ sid: string; status: string }>(`https://api.twilio.com/2010-04-01/Accounts/${c.sid}/Messages.json`, {
    form: {
      From: `whatsapp:${from}`,
      To: `whatsapp:${to.startsWith("+") ? to : `+${to}`}`,
      Body: text.slice(0, 1600),
      StatusCallback: twilioWebhookUrl(),
    },
  });
}

interface Sender {
  sender_id: string;
  status: string;
  profile?: { name?: string };
}

/** WhatsApp numbers registered in the platform Twilio account (status ONLINE = ready to use). */
export async function listWhatsAppSenders(): Promise<{ number: string; status: string; name: string | null }[]> {
  const out: { number: string; status: string; name: string | null }[] = [];
  let url: string | null = "https://messaging.twilio.com/v2/Channels/Senders?Channel=whatsapp&PageSize=100";
  for (let i = 0; url && i < 10; i++) {
    const page: { senders?: Sender[]; meta?: { next_page_url?: string | null } } = await twilio(url);
    for (const s of page.senders ?? []) {
      const n = normalizePhone(s.sender_id);
      if (n) out.push({ number: n, status: s.status, name: s.profile?.name ?? null });
    }
    url = page.meta?.next_page_url ?? null;
  }
  return out;
}

/** Admin "Test connection": a free account lookup plus the number of WhatsApp senders. */
export async function testTwilio(): Promise<string> {
  const c = creds();
  if (!c) throw new Error("Save the Account SID and Auth Token first.");
  const acct = await twilio<{ friendly_name: string; status: string }>(`https://api.twilio.com/2010-04-01/Accounts/${c.sid}.json`);
  const senders = await listWhatsAppSenders().catch(() => []);
  const online = senders.filter((s) => s.status === "ONLINE").length;
  const sandbox = twilioSandboxNumber();
  return `Connected to "${acct.friendly_name}" (${acct.status}). ${online} WhatsApp number${online === 1 ? "" : "s"} ready${sandbox ? `, plus the sandbox ${sandbox}` : ""}.`;
}

/**
 * Twilio signs each webhook: base64(HMAC-SHA1(authToken, url + sorted key/value pairs)).
 * We sign against our public URL, since the app sits behind nginx.
 */
export function verifyTwilioSignature(params: Record<string, string>, signature: string | null, url = twilioWebhookUrl(), token = creds()?.token) {
  if (!token || !signature) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const expected = createHmac("sha1", token).update(data, "utf8").digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Sends an approved WhatsApp template (Twilio Content API), for messages outside the 24-hour window. */
export async function sendTwilioTemplate(from: string, to: string, contentSid: string, variables: Record<string, string>) {
  const c = creds();
  if (!c) throw new Error("WhatsApp through Amah Live isn't set up yet.");
  return twilio<{ sid: string }>(`https://api.twilio.com/2010-04-01/Accounts/${c.sid}/Messages.json`, {
    form: {
      From: `whatsapp:${from}`,
      To: `whatsapp:${to.startsWith("+") ? to : `+${to}`}`,
      ContentSid: contentSid,
      ContentVariables: JSON.stringify(variables),
      StatusCallback: twilioWebhookUrl(),
    },
  });
}

/** Amah Live's Twilio Account SID (public identifier), for building API URLs. */
export const twilioAccountSid = () => creds()?.sid ?? null;
