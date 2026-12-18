import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { voiceSettings } from "@/lib/voice-settings";
import { platformTwilio, twilio, type TwilioCreds } from "@/server/twilio";

const API = (c: TwilioCreds) => `https://api.twilio.com/2010-04-01/Accounts/${c.sid}`;

/** Webhook URLs always name the workspace, so we know which account's token signed the request. */
export const voiceUrl = (workspaceId: string) => `${SITE_URL}/api/voice/incoming?w=${workspaceId}`;
export const statusUrl = (workspaceId: string) => `${SITE_URL}/api/voice/status?w=${workspaceId}`;

export interface TwilioNumber {
  sid: string;
  phone_number: string;
  friendly_name: string;
  voice_url: string | null;
  capabilities: { voice: boolean; sms: boolean };
}

export async function listNumbers(c: TwilioCreds): Promise<TwilioNumber[]> {
  const r = await twilio<{ incoming_phone_numbers: TwilioNumber[] }>(`${API(c)}/IncomingPhoneNumbers.json?PageSize=200`, {}, c);
  return r.incoming_phone_numbers;
}

/** Points a Twilio number's calls at this workspace's Amah Voice agent. */
export async function routeNumber(c: TwilioCreds, phone: string, workspaceId: string) {
  const n = (await listNumbers(c)).find((x) => x.phone_number === phone);
  if (!n) throw new Error(`${phone} isn't in this Twilio account.`);
  if (!n.capabilities.voice) throw new Error(`${phone} can't receive calls.`);
  await twilio(
    `${API(c)}/IncomingPhoneNumbers/${n.sid}.json`,
    { form: { VoiceUrl: voiceUrl(workspaceId), VoiceMethod: "POST", StatusCallback: statusUrl(workspaceId), StatusCallbackMethod: "POST" } },
    c,
  );
}

/** Checks a seller's Twilio keys and lists the numbers that can take calls. */
export async function inspectAccount(c: TwilioCreds) {
  const acct = await twilio<{ friendly_name: string; status: string; type: string }>(`${API(c)}.json`, {}, c);
  const numbers = (await listNumbers(c)).filter((n) => n.capabilities.voice).map((n) => ({ number: n.phone_number, name: n.friendly_name }));
  return { name: acct.friendly_name, status: acct.status, type: acct.type, numbers };
}

/** Amah Live's own numbers, with which workspace (if any) uses each one. */
export async function numberPool() {
  const c = platformTwilio();
  if (!c) throw new Error("Twilio isn't connected.");
  const [numbers, workspaces] = await Promise.all([listNumbers(c), db.workspace.findMany({ select: { id: true, name: true, voice: true } })]);
  const owner = new Map<string, { id: string; name: string }>();
  for (const w of workspaces) {
    const v = voiceSettings(w.voice);
    if (v.number && v.provider === "amah") owner.set(v.number, { id: w.id, name: w.name });
  }
  return numbers
    .filter((n) => n.capabilities.voice)
    .map((n) => ({ sid: n.sid, number: n.phone_number, name: n.friendly_name, routed: (n.voice_url ?? "").startsWith(`${SITE_URL}/api/voice/incoming`), workspace: owner.get(n.phone_number) ?? null }));
}

export async function searchAvailable(country: string, areaCode?: string) {
  const c = platformTwilio();
  if (!c) throw new Error("Twilio isn't connected.");
  const q = new URLSearchParams({ VoiceEnabled: "true", PageSize: "10", ...(areaCode ? { AreaCode: areaCode } : {}) });
  const r = await twilio<{ available_phone_numbers: { phone_number: string; friendly_name: string; locality: string; region: string }[] }>(
    `${API(c)}/AvailablePhoneNumbers/${encodeURIComponent(country)}/Local.json?${q}`,
    {},
    c,
  );
  return r.available_phone_numbers;
}

/** Buys a number on Amah Live's account (billed monthly by Twilio). Admin-only. */
export async function buyNumber(phone: string) {
  const c = platformTwilio();
  if (!c) throw new Error("Twilio isn't connected.");
  return twilio<TwilioNumber>(`${API(c)}/IncomingPhoneNumbers.json`, { form: { PhoneNumber: phone, FriendlyName: "Amah Voice" } }, c);
}

/** Places a call from the business number (the "Call me" button, or a test call). */
export async function placeCall(c: TwilioCreds, opts: { from: string; to: string; query: Record<string, string> }) {
  const q = new URLSearchParams(opts.query);
  return twilio<{ sid: string }>(
    `${API(c)}/Calls.json`,
    {
      form: {
        To: opts.to,
        From: opts.from,
        Url: `${SITE_URL}/api/voice/incoming?${q}`,
        Method: "POST",
        StatusCallback: `${SITE_URL}/api/voice/status?${q}`,
        StatusCallbackMethod: "POST",
        Timeout: "25",
      },
    },
    c,
  );
}
