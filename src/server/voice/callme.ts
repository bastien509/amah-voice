/**
 * "Call me" must never become a way to make the AI ring a stranger, a hotline or a paid number.
 * - Twilio Lookup (Line Type Intelligence) refuses numbers no customer would ask to be called on.
 * - Twilio Verify texts the visitor a code (or calls a landline with it): only a correct code places the call.
 * Both run in the business's own Twilio account. A verified number stays trusted for that visitor for 30 days.
 */
import type { Workspace } from "@prisma/client";
import { voiceSettings } from "@/lib/voice-settings";
import { TwilioError, type TwilioCreds } from "@/server/twilio";
import { saveVoice } from "./creds";

/** How long a number confirmed with a code stays trusted for the same visitor. */
export const TRUST_DAYS = 30;

/** Line types "Call me" never rings: paid, shared-cost, hotline-style or non-personal numbers. */
const REFUSED: Record<string, string> = {
  tollFree: "toll-free",
  premium: "premium-rate",
  sharedCost: "shared-cost",
  uan: "company switchboard",
  pager: "pager",
  voicemail: "voicemail-only",
};

export interface Line {
  valid: boolean;
  /** Twilio's line type (mobile, landline, fixedVoip, nonFixedVoip, …), or null when unknown. */
  type: string | null;
}

/** Why "Call me" won't ring this line, or null when it may. Unknown types are allowed: the code is the proof. */
export function lineRefusal(l: Line): string | null {
  if (!l.valid) return "That doesn't look like a real phone number. Please check it, with its country code.";
  const kind = l.type ? REFUSED[l.type] : undefined;
  return kind ? `We can't call ${kind} numbers. Please enter your own mobile or home number.` : null;
}

/** The code goes by text, or by a short call to a landline (landlines can't get texts). */
export const codeChannel = (l: Line): "sms" | "call" => (l.type === "landline" ? "call" : "sms");

const auth = (c: TwilioCreds) => `Basic ${Buffer.from(`${c.sid}:${c.token}`).toString("base64")}`;

async function form<T>(c: TwilioCreds, url: string, body?: Record<string, string>): Promise<T> {
  const r = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { authorization: auth(c), ...(body ? { "content-type": "application/x-www-form-urlencoded" } : {}) },
    body: body ? new URLSearchParams(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const j = (await r.json().catch(() => ({}))) as T & { message?: string; code?: number };
  if (!r.ok) throw new TwilioError(j.message ?? `Twilio answered ${r.status}`, j.code);
  return j;
}

/** Twilio Lookup, Line Type Intelligence. If Lookup itself fails, the line counts as unknown, not refused. */
export async function lookupLine(c: TwilioCreds, phone: string): Promise<Line> {
  try {
    const j = await form<{ valid?: boolean; line_type_intelligence?: { type?: string | null } | null }>(
      c,
      `https://lookups.twilio.com/v2/PhoneNumbers/${encodeURIComponent(phone)}?Fields=line_type_intelligence`,
    );
    return { valid: j.valid !== false, type: j.line_type_intelligence?.type ?? null };
  } catch (e) {
    console.warn("[call-me] lookup", e instanceof Error ? e.message : e);
    return { valid: true, type: null };
  }
}

/** The business's Twilio Verify service, made once (its name is what the visitor reads in the text). */
export async function verifyService(c: TwilioCreds, ws: Pick<Workspace, "id" | "name" | "voice">): Promise<string> {
  const known = voiceSettings(ws.voice).verifyServiceSid;
  if (known) return known;
  const made = await form<{ sid: string }>(c, "https://verify.twilio.com/v2/Services", { FriendlyName: ws.name.replace(/[^\p{L}\p{N} .&'-]/gu, "").trim().slice(0, 30) || "Amah Voice" });
  await saveVoice(ws.id, { verifyServiceSid: made.sid });
  return made.sid;
}

/** Sends the visitor a one-time code. */
export const sendCode = (c: TwilioCreds, service: string, to: string, channel: "sms" | "call") =>
  form<{ status: string }>(c, `https://verify.twilio.com/v2/Services/${service}/Verifications`, { To: to, Channel: channel });

/** Whether the code the visitor typed is the one Twilio sent to this number. */
export async function codeIsRight(c: TwilioCreds, service: string, to: string, code: string): Promise<boolean> {
  try {
    const j = await form<{ status?: string }>(c, `https://verify.twilio.com/v2/Services/${service}/VerificationCheck`, { To: to, Code: code });
    return j.status === "approved";
  } catch (e) {
    // 20404: no pending code for this number (expired, used, or too many tries).
    if (e instanceof TwilioError && e.code === 20404) return false;
    throw e;
  }
}

/** Words for the Twilio Verify errors a visitor can run into. */
export function verifyErrorText(e: unknown): string {
  const code = e instanceof TwilioError ? e.code : undefined;
  if (code === 60203 || code === 60202) return "Too many codes were asked for this number. Please wait a few minutes, or write to us here.";
  if (code === 60410 || code === 60605) return "We can't send a code to this number. Please write to us here instead.";
  if (code === 60200 || code === 21211 || code === 60205) return "We can't send a code to this number. Please check it, with its country code.";
  return "We couldn't send you a code right now. Please try again, or write to us here.";
}

/** A number this visitor already confirmed recently is trusted again without a new code. */
export const trusted = (v: { phone: string | null; phoneVerifiedAt: Date | null }, to: string, now = Date.now()) =>
  v.phone === to && !!v.phoneVerifiedAt && now - v.phoneVerifiedAt.getTime() < TRUST_DAYS * 86_400_000;
