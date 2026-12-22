/**
 * What Twilio Conversation Intelligence found in a call, and what Amah does with it.
 * - Live: Twilio notices a caller who wants a person; the team is alerted and the agent offers a transfer.
 * - After: Twilio's summary, sentiment, task completion and invented-facts check become the call's record.
 * Results are always read from Twilio's API with the business's own keys, never taken from the webhook body.
 */
import type { Workspace } from "@prisma/client";
import { db } from "@/lib/db";
import { voiceSettings } from "@/lib/voice-settings";
import { emitAgents, msgDto } from "@/server/hub";
import { OUTCOMES, TWILIO_OPERATORS, operatorResults, type OperatorResult } from "./conversations";
import { voiceCreds } from "./creds";

export interface Insights {
  /** Live: the caller wants a person, or is upset. */
  watch?: { wantsHuman: boolean; upset: boolean; reason: string };
  summary?: string;
  sentiment?: string;
  task?: { label: string; reason: string };
  invented?: { count: number; evidence: string[] };
  outcome?: { outcome: (typeof OUTCOMES)[number]; followUp: string };
}

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Reads Twilio's operator results, keeping the newest result of each operator. Unknown shapes are ignored. */
export function readInsights(results: OperatorResult[], ids: { outcomeOperatorId?: string; watchOperatorId?: string }): Insights {
  const newest = new Map<string, OperatorResult>();
  for (const r of results) {
    const prev = newest.get(r.operator?.id);
    if (!prev || String(r.dateCreated ?? "") >= String(prev.dateCreated ?? "")) newest.set(r.operator?.id, r);
  }
  const of = (id?: string) => (id ? rec(newest.get(id)?.result) : {});
  const has = (id?: string) => Boolean(id && newest.has(id));
  const out: Insights = {};

  if (has(ids.watchOperatorId)) {
    const w = of(ids.watchOperatorId);
    out.watch = { wantsHuman: w.wantsHuman === true, upset: w.upset === true, reason: str(w.reason).slice(0, 200) };
  }
  const summary = str(of(TWILIO_OPERATORS.summary).text);
  if (summary) out.summary = summary.slice(0, 2000);
  const sentiment = str(of(TWILIO_OPERATORS.sentiment).label).toLowerCase();
  if (sentiment) out.sentiment = sentiment;
  const task = of(TWILIO_OPERATORS.taskCompletion);
  if (str(task.label)) out.task = { label: str(task.label).toUpperCase(), reason: str(task.reason).slice(0, 400) };
  if (has(TWILIO_OPERATORS.hallucination)) {
    const h = of(TWILIO_OPERATORS.hallucination);
    const items = Array.isArray(h.hallucinations) ? h.hallucinations.map(rec) : [];
    // Twilio notes the count may be off: the list is what counts.
    out.invented = { count: h.hallucination_detected === true ? Math.max(items.length, 1) : items.length, evidence: items.map((i) => str(i.evidence)).filter(Boolean).slice(0, 3) };
  }
  const o = of(ids.outcomeOperatorId);
  if (str(o.outcome)) {
    const value = str(o.outcome);
    const outcome = (OUTCOMES as readonly string[]).includes(value) ? (value as (typeof OUTCOMES)[number]) : "other";
    out.outcome = { outcome, followUp: str(o.followUp).slice(0, 300) };
  }
  return out;
}

const TASK: Record<string, string> = { RESOLVED: "Resolved", UNRESOLVED: "Not resolved", ESCALATED: "Handed to a person", AGENT_DECLINED: "Declined by the agent" };

/** The call summary the team reads in the inbox, from Twilio's analysis. */
export function summaryNote(i: Insights, duration: string) {
  const facts = [
    i.task ? TASK[i.task.label] ?? i.task.label : "",
    i.sentiment ? `${i.sentiment[0].toUpperCase()}${i.sentiment.slice(1)} caller` : "",
    i.invented ? (i.invented.count ? `⚠️ ${i.invented.count} possible invented ${i.invented.count === 1 ? "fact" : "facts"}` : "No invented facts") : "",
  ].filter(Boolean);
  return [
    `📋 Call summary · ${duration} · Twilio Conversation Intelligence`,
    i.summary ?? "",
    i.outcome?.followUp ? `Next step: ${i.outcome.followUp}` : "",
    facts.join(" · "),
    ...(i.invented?.evidence ?? []).map((e) => `⚠️ ${e}`),
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Whether every after-call result is in. Twilio stores the five results one by one, so the first
 * announcement can come before all of them can be read.
 */
export const afterCallComplete = (i: Insights) => Boolean(i.summary && i.sentiment && i.task && i.invented && i.outcome);

/** The live alert the team reads: what Twilio noticed, then its reason. */
export const alertText = (w: NonNullable<Insights["watch"]>) =>
  `the caller ${w.wantsHuman ? "wants a person" : "is upset"}${w.upset && w.wantsHuman ? " and is upset" : ""}${w.reason ? ` — ${w.reason}` : ""}`;

/** A live call that can react to Twilio's live analysis (Amah's VoiceSession). */
export interface LiveCall {
  twilioAlert(reason: string): void;
}
const g = globalThis as unknown as { __tacLive?: Map<string, LiveCall>; __tacSettling?: Set<string>; __tacWritten?: Set<string> };
/** Live Agent Connect calls by their Conversation Orchestrator conversation. */
export const liveByConversation: Map<string, LiveCall> = (g.__tacLive ??= new Map());
/** Conversations whose after-call results are still arriving, and those already written. */
const settling: Set<string> = (g.__tacSettling ??= new Set());
const written: Set<string> = (g.__tacWritten ??= new Set());
const RETRIES = 6;
const RETRY_MS = 5000;

const mmss = (s: number) => `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;

/** Twilio announced new results for a conversation: read them from Twilio and act on them. */
export async function handleIntelligence(ws: Workspace, conversationId: string, attempt = 0): Promise<void> {
  const c = voiceCreds(ws);
  const s = voiceSettings(ws.voice).agentConnect;
  if (!c || !s) return;
  const i = readInsights(await operatorResults(c, conversationId), s);

  if (i.watch && (i.watch.wantsHuman || i.watch.upset)) liveByConversation.get(conversationId)?.twilioAlert(alertText(i.watch));

  if (!i.summary && !i.task && !i.outcome) return;
  if (written.has(conversationId)) return;
  // Wait for all five after-call results (one check every few seconds), then write once.
  if (!afterCallComplete(i) && attempt < RETRIES) {
    if (attempt === 0 && settling.has(conversationId)) return;
    settling.add(conversationId);
    setTimeout(() => void handleIntelligence(ws, conversationId, attempt + 1).catch((e) => console.warn("[intelligence]", e instanceof Error ? e.message : e)), RETRY_MS);
    return;
  }
  settling.delete(conversationId);
  const call = await db.call.findFirst({ where: { twilioConversationId: conversationId, workspaceId: ws.id } });
  if (!call || (call.insights as { written?: boolean } | null)?.written) return;
  written.add(conversationId);
  await db.call.update({
    where: { id: call.id },
    data: {
      summary: i.summary ?? call.summary,
      outcome: call.outcome === "transferred" ? call.outcome : (i.outcome?.outcome ?? call.outcome),
      insights: { written: true, source: "twilio-conversation-intelligence", sentiment: i.sentiment ?? null, task: i.task ?? null, invented: i.invented ?? null, followUp: i.outcome?.followUp ?? null },
    },
  });
  if (!call.conversationId) return;
  const msg = await db.message.create({ data: { conversationId: call.conversationId, senderType: "SYSTEM", body: summaryNote(i, mmss(call.durationSec)) } });
  emitAgents(ws.id, "message:new", msgDto(msg));
}
