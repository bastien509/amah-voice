import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { planOf } from "@/lib/plans";
import { VOICE_LANGUAGES, voiceSettings, type VoiceLanguage } from "@/lib/voice-settings";
import { aiConfigured } from "@/server/ai";
import { whatsappDigits, type ChannelSettings } from "@/server/channels";
import { normalizePhone, twilioConfigured } from "@/server/twilio";
import { saveVoice } from "@/server/voice/creds";

/** Amah Voice settings, usage and recent calls for the Channels page. */
export const GET = authed(async (_req, { workspace }) => {
  const plan = planOf(workspace.plan);
  const s = voiceSettings(workspace.voice);
  const calls = await db.call.findMany({
    where: { workspaceId: workspace.id },
    orderBy: { startedAt: "desc" },
    take: 8,
    select: { id: true, direction: true, fromNumber: true, toNumber: true, startedAt: true, durationSec: true, outcome: true, summary: true, status: true, conversationId: true, insights: true },
  });
  return json({
    allowed: plan.voiceMinutes > 0,
    managedAllowed: plan.voiceManagedNumber,
    managedAvailable: twilioConfigured(),
    available: aiConfigured(),
    settings: s,
    usage: { usedMinutes: Math.ceil(workspace.voiceSecondsUsed / 60), limitMinutes: plan.voiceMinutes },
    whatsappConnected: Boolean(whatsappDigits(workspace.channels as ChannelSettings)),
    calls,
  });
});

const Schema = z.object({
  enabled: z.boolean(),
  agentName: z.string().trim().min(1, "Give your agent a name").max(40),
  greeting: z.string().trim().max(300),
  voice: z.enum(["female", "male"]),
  languages: z.array(z.enum(VOICE_LANGUAGES.map((l) => l.code) as [string, ...string[]])).min(1, "Pick at least one language").max(4),
  transferTo: z.string().trim().max(30),
  instructions: z.string().trim().max(3000),
  whatsappFollowup: z.boolean(),
  callMe: z.boolean(),
  maxCallMinutes: z.number().int().min(2).max(20),
  paymentLinks: z.boolean().optional(),
  maxPaymentAmount: z.number().min(1).max(100000).optional(),
});

export const PUT = authed(
  async (req, { workspace }) => {
    if (!planOf(workspace.plan).voiceMinutes) return fail("Your plan doesn't include the phone agent.", 402);
    const r = await body(req, Schema);
    if ("error" in r) return r.error;
    const transferTo = r.data.transferTo ? normalizePhone(r.data.transferTo) : "";
    if (transferTo === null) return fail("Enter the transfer number with its country code, e.g. +1 809 555 0100.", 422);
    const current = voiceSettings(workspace.voice);
    if (r.data.enabled && !current.number) return fail("Connect a phone number first.", 409);
    await saveVoice(workspace.id, { ...r.data, languages: r.data.languages as VoiceLanguage[], transferTo });
    const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspace.id } });
    return json({ settings: voiceSettings(ws.voice) });
  },
  { ownerOnly: true },
);

/** Disconnects the phone number (and the seller's Twilio keys). Settings like greeting and voice are kept. */
export const DELETE = authed(
  async (_req, { workspace }) => {
    // Agent Connect's parts belong to the disconnected account, so they're forgotten here too.
    await saveVoice(workspace.id, { enabled: false, number: null, accountSid: null, authToken: null, provider: "own", engine: "relay", agentConnect: null, apiSecret: null, verifyServiceSid: null });
    return json({ ok: true });
  },
  { ownerOnly: true },
);
