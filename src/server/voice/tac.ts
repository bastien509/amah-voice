/**
 * Twilio Agent Connect (TAC) for Amah Voice.
 *
 * With Agent Connect, Twilio owns the call's plumbing: Conversation Relay connects the call, every
 * call is recorded in Conversation Orchestrator, and before the agent answers, Agent Connect brings
 * what Conversation Memory knows about this customer (observations and summaries from earlier calls
 * and texts). Amah's own agent (Claude, the business knowledge, the tools) does the talking, and
 * streams its answer back through Agent Connect.
 *
 * Each business runs in its own Twilio account, so each gets its own Agent Connect instance.
 */
import { createHash } from "node:crypto";
import type { Workspace } from "@prisma/client";
import { TAC, TACConfig, VoiceChannel, type TACMemoryResponse } from "twilio-agent-connect";
import { SITE_URL } from "@/lib/site";
import { voiceSettings } from "@/lib/voice-settings";
import { agentConnectKey, voiceCreds } from "./creds";

/** Where Conversation Relay opens the call's WebSocket when Agent Connect runs the call. */
export const TAC_WS_PATH = "/voice/tac";

export interface Agent {
  tac: TAC;
  voice: VoiceChannel;
}

/** What a live call must offer Agent Connect: Amah's VoiceSession implements it. */
export interface TacCall {
  tacTurn(o: { text: string; memory: TACMemoryResponse | undefined; conversationId: string; signal?: AbortSignal; voice: VoiceChannel }): Promise<void>;
  tacInterrupted(heard: string): void;
  tacKey(digit: string, conversationId: string | undefined, voice: VoiceChannel): Promise<void>;
}

const g = globalThis as unknown as { __tacCalls?: Map<string, TacCall>; __tacAgents?: Map<string, { key: string; agent: Promise<Agent> }> };
/** Live Agent Connect calls by Call SID: Agent Connect owns the socket, the session does the talking. */
export const tacCalls: Map<string, TacCall> = (g.__tacCalls ??= new Map());
const agents: Map<string, { key: string; agent: Promise<Agent> }> = (g.__tacAgents ??= new Map());

/** The Agent Connect settings for one business, or null when it isn't turned on and set up. */
export function tacConfigFor(ws: Pick<Workspace, "voice">) {
  const s = voiceSettings(ws.voice);
  const c = voiceCreds(ws);
  const key = agentConnectKey(ws);
  if (s.engine !== "tac" || !s.agentConnect || !c || !key || !s.number) return null;
  return {
    accountSid: c.sid,
    authToken: c.token,
    apiKey: key.sid,
    apiSecret: key.secret,
    phoneNumbers: [s.number],
    conversationConfigurationId: s.agentConnect.configurationId,
    voicePublicDomain: new URL(SITE_URL).host,
    voiceWebsocketPath: TAC_WS_PATH,
    voiceActionPath: "/api/voice/action",
    // The most useful facts and the last few summaries; the call's own words come from the call.
    memoryConfig: { observationsLimit: 20, summariesLimit: 5, communicationsLimit: 0 },
  };
}

/** The business's Agent Connect instance, made on first use and remade when its settings change. */
export function agentFor(ws: Pick<Workspace, "id" | "voice">): Promise<Agent> | null {
  const config = tacConfigFor(ws);
  if (!config) return null;
  const key = createHash("sha256").update(JSON.stringify(config)).digest("hex");
  const cached = agents.get(ws.id);
  if (cached?.key === key) return cached.agent;
  const agent = makeAgent(config);
  agents.set(ws.id, { key, agent });
  agent.catch(() => agents.get(ws.id)?.agent === agent && agents.delete(ws.id));
  return agent;
}

async function makeAgent(config: NonNullable<ReturnType<typeof tacConfigFor>>): Promise<Agent> {
  const tac = await TAC.create({ config: new TACConfig(config) });
  // Memory is fetched once per call, before the first answer, and reused for every turn.
  const voice = new VoiceChannel(tac, { memoryMode: "once" });
  tac.registerChannel(voice);

  tac.onMessageReady(async ({ message, memory, session, abortSignal, conversationId }) => {
    const call = session.callSid ? tacCalls.get(session.callSid) : undefined;
    if (!call) return;
    await call.tacTurn({ text: message, memory, conversationId: String(conversationId), signal: abortSignal, voice });
  });
  tac.onInterrupt(({ utteranceUntilInterrupt, session }) => {
    if (session.callSid) tacCalls.get(session.callSid)?.tacInterrupted(utteranceUntilInterrupt ?? "");
  });
  voice.onDtmf(async (e) => {
    if (e.callSid) await tacCalls.get(e.callSid)?.tacKey(e.digit, e.conversationId ? String(e.conversationId) : undefined, voice);
  });
  return { tac, voice };
}
