import type { Workspace } from "@prisma/client";
import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { planOf } from "@/lib/plans";
import { voiceSettings, type VoiceSettings } from "@/lib/voice-settings";
import { aiConfigured } from "@/server/ai";
import { platformTwilio, verifyTwilioSignature } from "@/server/twilio";
import { voiceCreds } from "./creds";
import { twiml, xml } from "./twiml";

/**
 * Parses a Twilio voice webhook and checks its signature. Requests from a seller's own Twilio
 * account are signed with *their* Auth Token, so we find the workspace first (?w= on every URL
 * we give Twilio, or the dialed number) and verify with that account's token.
 */
export async function twilioRequest(req: Request): Promise<{ p: Record<string, string>; ws: Workspace | null } | null> {
  const p = Object.fromEntries(new URLSearchParams(await req.text())) as Record<string, string>;
  const u = new URL(req.url);
  const url = `${SITE_URL}${u.pathname}${u.search}`;
  const w = u.searchParams.get("w");
  let ws = w ? await db.workspace.findUnique({ where: { id: w } }) : null;
  if (!ws && p.To) ws = (await workspaceForNumber(p.To))?.ws ?? null;
  const token = ws ? voiceCreds(ws)?.token : platformTwilio()?.token;
  return verifyTwilioSignature(p, req.headers.get("x-twilio-signature"), url, token) ? { p, ws } : null;
}

export const forbidden = () => new Response("Invalid signature", { status: 403 });

/** Why a workspace can't use the AI phone agent right now, or null if it can. */
export function voiceBlocked(ws: Workspace, s: VoiceSettings): string | null {
  const plan = planOf(ws.plan);
  if (ws.suspended) return "suspended";
  if (!plan.voiceMinutes) return "plan";
  if (s.provider === "amah" && !plan.voiceManagedNumber) return "plan";
  if (!s.enabled || !s.number) return "off";
  if (!voiceCreds(ws)) return "twilio";
  if (ws.voiceSecondsUsed >= plan.voiceMinutes * 60) return "minutes";
  if (!aiConfigured()) return "ai";
  return null;
}

export async function workspaceForNumber(number: string) {
  const ws = await db.workspace.findFirst({ where: { voice: { path: ["number"], equals: number } } });
  return ws ? { ws, settings: voiceSettings(ws.voice) } : null;
}

/** When the AI can't take the call: forward to the team if possible, otherwise voicemail. */
export function fallbackTwiml(ws: Workspace | null, s: VoiceSettings | null, callerId: string) {
  const name = ws?.name ?? "us";
  if (ws && s?.transferTo) {
    return twiml(
      `<Say>Thanks for calling ${xml(name)}. Please hold while we connect you.</Say>` +
        `<Dial callerId="${xml(callerId)}" timeout="25" action="${xml(`${SITE_URL}/api/voice/dial-result?w=${ws.id}`)}"><Number>${xml(s.transferTo)}</Number></Dial>`,
    );
  }
  return voicemailTwiml(ws, `Thanks for calling ${name}. Nobody can take your call right now.`);
}

export function voicemailTwiml(ws: Workspace | null, intro: string) {
  if (!ws) return twiml(`<Say>${xml(intro)} Goodbye.</Say><Hangup/>`);
  return twiml(
    `<Say>${xml(intro)} Please leave your name, number and message after the tone.</Say>` +
      `<Record maxLength="120" playBeep="true" trim="trim-silence" recordingStatusCallback="${xml(`${SITE_URL}/api/voice/recording?w=${ws.id}`)}" recordingStatusCallbackMethod="POST" action="${xml(`${SITE_URL}/api/voice/goodbye?w=${ws.id}`)}"/>`,
  );
}
