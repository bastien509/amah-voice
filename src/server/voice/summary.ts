import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { db } from "@/lib/db";
import { anthropic } from "@/server/ai";
import { setting } from "@/server/config";
import { emitAgents, msgDto } from "@/server/hub";
import type { VoiceSession } from "./session";

const Summary = z.object({
  summary: z.string().describe("2-3 sentences for the business owner: who called, what they wanted, what was agreed or what's pending."),
  outcome: z.enum(["answered", "order", "booking", "quote", "callback", "message", "transferred", "no_conversation", "other"]),
  followUp: z.string().describe("What the team should do next, or an empty string if nothing."),
});

const mmss = (s: number) => `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;

/** Runs when the AI part of a call ends: usage, call record and a summary for the team. */
export async function finishCall(s: VoiceSession) {
  const seconds = Math.max(1, Math.round((Date.now() - s.startedAt) / 1000));
  await db.workspace.update({ where: { id: s.workspace.id }, data: { voiceSecondsUsed: { increment: seconds } } });

  // Twilio Conversation Intelligence writes this call's summary when its conversation closes. Ours is only
  // the fallback, if Twilio's hasn't arrived after two minutes.
  if (s.twilioWritesSummary()) {
    await db.call.update({
      where: { callSid: s.callSid },
      data: { endedAt: new Date(), durationSec: seconds, language: s.lang, status: s.outcome === "transferred" ? "transferred" : "completed", ...(s.outcome ? { outcome: s.outcome } : {}) },
    });
    setTimeout(() => {
      void db.call
        .findUnique({ where: { callSid: s.callSid } })
        .then((c) => (c && !c.summary ? writeSummary(s, seconds) : undefined))
        .catch((e) => console.error("[voice] fallback summary", e));
    }, 120_000);
    return;
  }
  await writeSummary(s, seconds);
}

/** Amah's own call summary (Claude), used when Twilio Conversation Intelligence isn't. */
async function writeSummary(s: VoiceSession, seconds: number) {
  const lines = await db.message.findMany({
    where: { conversationId: s.conversation.id, createdAt: { gte: new Date(s.startedAt - 5000) }, senderType: { in: ["VISITOR", "AI", "SYSTEM"] } },
    orderBy: { createdAt: "asc" },
    select: { senderType: true, body: true },
  });
  const spoken = lines.filter((l) => l.senderType !== "SYSTEM");
  let summary: z.infer<typeof Summary> | null = null;
  const api = anthropic();
  if (api && spoken.length) {
    try {
      const transcript = lines.map((l) => `${l.senderType === "VISITOR" ? "Caller" : l.senderType === "AI" ? "Agent" : "Note"}: ${l.body}`).join("\n");
      const r = await api.messages.parse({
        model: setting("AI_MODEL") || "claude-haiku-5-5",
        max_tokens: 500,
        system: "You summarize phone calls handled by an AI receptionist for a busy business owner. Be factual and brief. Write in English.",
        messages: [{ role: "user", content: `Business: ${s.workspace.name}\n\nCall transcript:\n${transcript.slice(0, 20000)}` }],
        output_config: { format: zodOutputFormat(Summary), effort: "low" },
      });
      summary = r.parsed_output ?? null;
    } catch (e) {
      console.error("[voice] summary failed", e instanceof Error ? e.message : e);
    }
  }

  const outcome = s.outcome ?? summary?.outcome ?? (spoken.length ? "answered" : "no_conversation");
  await db.call.update({
    where: { callSid: s.callSid },
    data: {
      endedAt: new Date(),
      durationSec: seconds,
      language: s.lang,
      outcome,
      summary: summary?.summary ?? null,
      status: s.outcome === "transferred" ? "transferred" : "completed",
    },
  });

  const body = [`📋 Call summary · ${mmss(seconds)}`, summary?.summary ?? (spoken.length ? "" : "The caller hung up before saying anything."), summary?.followUp ? `Next step: ${summary.followUp}` : ""]
    .filter(Boolean)
    .join("\n");
  const msg = await db.message.create({ data: { conversationId: s.conversation.id, senderType: "SYSTEM", body } });
  emitAgents(s.workspace.id, "message:new", msgDto(msg));
}
