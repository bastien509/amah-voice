import { createHmac, timingSafeEqual } from "node:crypto";
import { SITE_URL } from "@/lib/site";
import { VOICES, VOICE_LANGUAGES, defaultGreeting, type VoiceSettings } from "@/lib/voice-settings";

/** Escapes text for XML attributes and content. */
export const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export const twiml = (body: string) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, { headers: { "content-type": "text/xml" } });

const secret = () => `amah-voice:${process.env.JWT_SECRET ?? ""}`;

/** Signs the live-call WebSocket link, so only calls we set up can open a voice session. */
export function signRelay(params: Record<string, string>) {
  const q = new URLSearchParams(params);
  q.sort();
  const sig = createHmac("sha256", secret()).update(q.toString()).digest("base64url");
  q.set("sig", sig);
  return q.toString();
}

export function verifyRelay(query: URLSearchParams): Record<string, string> | null {
  const sig = query.get("sig") ?? "";
  const q = new URLSearchParams(query);
  q.delete("sig");
  q.sort();
  const expected = createHmac("sha256", secret()).update(q.toString()).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const out = Object.fromEntries(q);
  // Links are only valid for 10 minutes after the call is answered.
  if (!out.ts || Date.now() - Number(out.ts) > 10 * 60_000) return null;
  return out;
}

const wsBase = () => SITE_URL.replace(/^http/, "ws");

/**
 * The TwiML that hands a call to Conversation Relay:
 * Deepgram speech recognition (automatic language detection when several languages are on),
 * ElevenLabs v4 voice, semantic turn detection, barge-in, backchannel and echo filtering.
 */
export function relayTwiml(opts: { settings: VoiceSettings; business: string; workspaceId: string; callSid: string; conversationId?: string; visitorId?: string; hints: string[]; greeting?: string }) {
  const s = opts.settings;
  const multi = s.languages.length > 1;
  const voice = VOICES[s.voice].id;
  const greeting = opts.greeting ?? (s.greeting.trim() || defaultGreeting(s, opts.business));
  const relayUrl = `${wsBase()}/voice/relay?${signRelay({
    w: opts.workspaceId,
    c: opts.callSid,
    ts: String(Date.now()),
    greet: greeting.slice(0, 300),
    ...(opts.conversationId ? { conv: opts.conversationId } : {}),
    ...(opts.visitorId ? { v: opts.visitorId } : {}),
  })}`;
  const attrs: Record<string, string> = {
    url: relayUrl,
    welcomeGreeting: greeting,
    welcomeGreetingInterruptible: "speech",
    ttsProvider: "ElevenLabs",
    voice,
    transcriptionProvider: "Deepgram",
    speechModel: "nova-3-general",
    interruptible: "any",
    interruptSensitivity: "medium",
    ignoreBackchannel: "true",
    echoPromptFiltering: "true",
    dtmfDetection: "true",
    hints: opts.hints.filter(Boolean).slice(0, 40).join(","),
    ...(multi ? { ttsLanguage: "multi", transcriptionLanguage: "multi" } : { language: s.languages[0], turnDetection: "true" }),
  };
  const attrText = Object.entries(attrs)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}="${xml(v)}"`)
    .join(" ");
  // One <Language> per enabled language: Deepgram uses them as hints in automatic mode,
  // and the agent can switch to any of them mid-call.
  const langs = s.languages
    .map((code) => `<Language code="${code}" ttsProvider="ElevenLabs" voice="${xml(voice)}" transcriptionProvider="Deepgram" speechModel="nova-3-general"/>`)
    .join("");
  return `<Connect action="${xml(`${SITE_URL}/api/voice/action?w=${opts.workspaceId}`)}"><ConversationRelay ${attrText}>${langs}</ConversationRelay></Connect>`;
}

export const languageLabel = (code: string) => VOICE_LANGUAGES.find((l) => code.toLowerCase().startsWith(l.code.slice(0, 2)))?.label ?? code;
