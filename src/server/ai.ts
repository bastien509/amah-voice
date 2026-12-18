import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { KnowledgeItem, Message, PageView, Visitor, Workspace } from "@prisma/client";
import { db } from "@/lib/db";
import { planOf } from "@/lib/plans";
import { setting } from "@/server/config";
import { aiBlocks, type Attachment } from "@/server/media";

export interface AiSettings {
  enabled?: boolean;
  /** always: AI answers first. offline: only when no agent is online. */
  mode?: "always" | "offline";
  name?: string;
  tone?: string;
  instructions?: string;
}

const Reply = z.object({
  reply: z.string().describe("The message to send to the visitor. Plain text, short, friendly."),
  handoff: z
    .boolean()
    .describe("true when a human should take over: the visitor asks for a person, is upset, or the answer is not in the knowledge."),
  knowledgeMissing: z
    .boolean()
    .describe("true when the visitor asked a question whose answer is NOT in the business knowledge (so the business should add it)."),
});

export const SMART_AI_MONTHLY_CAP = 300;

let client: { id: string; api: Anthropic } | null = null;
export function anthropic() {
  const key = setting("ANTHROPIC_API_KEY");
  if (!key) return null;
  const workspace = setting("ANTHROPIC_WORKSPACE_ID")?.trim();
  // Rebuilt when the key or workspace is changed from the admin panel.
  const id = `${key}|${workspace ?? ""}`;
  if (client?.id !== id)
    client = { id, api: new Anthropic({ apiKey: key, defaultHeaders: workspace ? { "anthropic-workspace-id": workspace } : undefined }) };
  return client.api;
}

/** Checks the configured key with a free API call (lists models). */
export async function testAnthropic(): Promise<string> {
  const api = anthropic();
  if (!api) throw new Error("No Claude API key is set.");
  const page = await api.models.list({ limit: 5 });
  return `Connected. ${page.data.length ? "Models available, e.g. " + page.data[0].id : "No models listed"}.`;
}

export function aiConfigured() {
  return Boolean(setting("ANTHROPIC_API_KEY"));
}

type FullConv = {
  workspace: Workspace & { knowledge: KnowledgeItem[] };
  visitor: Visitor & { pageViews: PageView[] };
  messages: Message[];
};

async function loadConversation(conversationId: string): Promise<FullConv | null> {
  return db.conversation.findUnique({
    where: { id: conversationId },
    include: {
      workspace: { include: { knowledge: { orderBy: { createdAt: "asc" }, take: 60 } } },
      visitor: { include: { pageViews: { orderBy: { createdAt: "desc" }, take: 5 } } },
      messages: { orderBy: { createdAt: "desc" }, take: 24 },
    },
  });
}

function knowledgeText(ws: FullConv["workspace"]) {
  return ws.knowledge
    .map((k) => `### ${k.title}\n${k.content}`)
    .join("\n\n")
    .slice(0, 60_000);
}

/** The business's knowledge and rules. Kept identical between calls so prompt caching reuses it. */
export function businessContext(ws: FullConv["workspace"], settings: AiSettings) {
  return [
    settings.tone ? `Tone: ${settings.tone}.` : "",
    settings.instructions ? `Rules from the business owner:\n${settings.instructions}` : "",
    `\n# Business knowledge\n${knowledgeText(ws) || "(No knowledge added yet.)"}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Conversation as alternating user/assistant turns (visitor = user). */
function transcript(conv: FullConv, labelAgents: boolean) {
  const history = [...conv.messages].reverse();
  const messages: Anthropic.MessageParam[] = [];
  for (const m of history) {
    if (m.senderType === "SYSTEM") continue;
    const role = m.senderType === "VISITOR" ? "user" : "assistant";
    const text = m.senderType === "AGENT" && labelAgents ? `[Human agent] ${m.body}` : m.body;
    const last = messages[messages.length - 1];
    if (last && last.role === role && typeof last.content === "string") last.content += `\n${text}`;
    else messages.push({ role, content: text });
  }
  if (messages[0]?.role === "assistant") messages.unshift({ role: "user", content: "(visitor opened the chat)" });
  return messages;
}

function lastVisitorText(conv: FullConv) {
  return conv.messages.find((m) => m.senderType === "VISITOR")?.body ?? "";
}

function modelFor(ws: Workspace) {
  const plan = planOf(ws.plan);
  return plan.smartAi && ws.aiUsed < SMART_AI_MONTHLY_CAP ? setting("AI_MODEL_PRO") || "claude-sonnet-5-5" : setting("AI_MODEL") || "claude-haiku-5-5";
}

export interface AiReply {
  reply: string;
  handoff: boolean;
  knowledgeMissing: boolean;
  question: string;
}

/**
 * Generates the AI agent's reply for a conversation.
 * Returns null when the AI is off, not configured, or the call failed.
 */
export async function aiReply(conversationId: string): Promise<AiReply | null> {
  const api = anthropic();
  if (!api) return null;
  const conv = await loadConversation(conversationId);
  if (!conv) return null;
  const ws = conv.workspace;
  const settings = (ws.ai ?? {}) as AiSettings;

  const system = [
    {
      type: "text" as const,
      text: [
        `You are ${settings.name || "the assistant"}, the live-chat support agent for ${ws.name}${ws.websiteUrl ? ` (${ws.websiteUrl})` : ""}.`,
        "You chat with website visitors in a small chat window. Keep replies short (1-3 sentences), warm and concrete.",
        "Reply in the visitor's language.",
        "Only state facts found in the business knowledge below. If the answer is not there, say you'll connect them with the team, set handoff to true and knowledgeMissing to true.",
        "Set handoff to true when the visitor asks for a human, wants to buy something that needs a person, is upset, or shares an issue you can't solve.",
        "Set knowledgeMissing to false for greetings, thanks and small talk.",
        "Never invent prices, policies, discounts or order details.",
        "Visitors may send photos or PDFs, often a payment receipt (MonCash, bank transfer, PayPal, cash deposit). Read it and briefly say what you see: method, amount, date and reference. Thank them and say the team will check it and confirm. Never say the payment is confirmed or received yourself, and set handoff to true so a person verifies it. If the photo is unreadable, ask them to send a clearer one.",
        businessContext(ws, settings),
      ].join("\n"),
      cache_control: { type: "ephemeral" as const },
    },
  ];

  const messages = transcript(conv, true);
  if (!messages.length || messages[messages.length - 1].role !== "user") return null;
  const pages = conv.visitor.pageViews.map((p) => p.title || p.url).join(" <- ");
  if (pages) {
    const last = messages[messages.length - 1];
    last.content = `${last.content}\n\n(Context, not from the visitor: recently viewed pages: ${pages})`;
  }

  // Photos and PDFs the visitor sent since the last reply: show them to the model.
  const fresh: Attachment[] = [];
  for (const m of conv.messages) {
    if (m.senderType !== "VISITOR") break;
    fresh.push(...((m.attachments as Attachment[] | null) ?? []));
  }
  if (fresh.length) {
    const blocks = await aiBlocks(fresh);
    if (blocks.length) {
      const last = messages[messages.length - 1];
      last.content = [...blocks, { type: "text" as const, text: String(last.content) }];
    }
  }

  const question = lastVisitorText(conv);
  try {
    const res = await api.messages.parse({
      model: modelFor(ws),
      max_tokens: 1024,
      system,
      messages,
      output_config: { format: zodOutputFormat(Reply), effort: "low" },
    });
    if (res.stop_reason === "refusal") return { reply: "Let me connect you with someone from our team.", handoff: true, knowledgeMissing: false, question };
    const out = res.parsed_output;
    if (!out?.reply) return null;
    return { reply: out.reply.trim(), handoff: Boolean(out.handoff), knowledgeMissing: Boolean(out.knowledgeMissing), question };
  } catch (e) {
    console.error("[ai] reply failed", e instanceof Error ? e.message : e);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Copilot: drafts for human agents (never sent automatically)
// ---------------------------------------------------------------------------
export type CopilotMode = "suggest" | "shorter" | "friendlier" | "fix" | "kreyol" | "french" | "english";

const REWRITE: Record<Exclude<CopilotMode, "suggest">, string> = {
  shorter: "Make it shorter and clearer. Keep every fact.",
  friendlier: "Make it warmer and friendlier, still professional. Keep every fact.",
  fix: "Fix spelling, grammar and punctuation only. Keep the language and the meaning.",
  kreyol: "Translate it to Haitian Creole (Kreyòl ayisyen), natural and conversational.",
  french: "Translate it to French, natural and conversational.",
  english: "Translate it to English, natural and conversational.",
};

export class CopilotError extends Error {}

/** Drafts a reply for the agent, or rewrites the agent's own draft. Returns plain text. */
export async function copilot(conversationId: string, mode: CopilotMode, draft = ""): Promise<string> {
  const api = anthropic();
  if (!api) throw new CopilotError("The AI service isn't configured on the server yet.");
  const conv = await loadConversation(conversationId);
  if (!conv) throw new CopilotError("Conversation not found");
  const ws = conv.workspace;
  const settings = (ws.ai ?? {}) as AiSettings;

  const system = [
    {
      type: "text" as const,
      text: [
        `You help the customer-support team of ${ws.name}${ws.websiteUrl ? ` (${ws.websiteUrl})` : ""} write chat replies.`,
        "Write only the message text the agent will send: no greeting line like 'Here is a reply', no quotes, no notes.",
        "Use the business knowledge below for facts. If a fact isn't there, don't invent it: write the reply so the agent can fill it in, using [brackets] for the missing detail.",
        "Keep it short (1-4 sentences), warm and specific, in the visitor's language unless asked to translate.",
        businessContext(ws, settings),
      ].join("\n"),
      cache_control: { type: "ephemeral" as const },
    },
  ];

  const conversation = transcript(conv, false)
    .map((m) => `${m.role === "user" ? "Visitor" : "Business"}: ${m.content as string}`)
    .join("\n");
  const task =
    mode === "suggest"
      ? `Conversation so far:\n${conversation}\n\nWrite the business's next reply to the visitor.`
      : `Conversation so far:\n${conversation}\n\nThe agent's draft reply:\n${draft}\n\n${REWRITE[mode]} Return only the rewritten message.`;

  try {
    const res = await api.messages.create({
      model: setting("AI_MODEL") || "claude-haiku-5-5",
      max_tokens: 1024,
      system,
      messages: [{ role: "user", content: task }],
      output_config: { effort: "low" },
    });
    if (res.stop_reason === "refusal") throw new CopilotError("The AI declined to write this reply. Please write it yourself.");
    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    if (!text) throw new CopilotError("The AI returned an empty draft. Please try again.");
    return text;
  } catch (e) {
    if (e instanceof CopilotError) throw e;
    console.error("[copilot]", e instanceof Error ? e.message : e);
    throw new CopilotError("Copilot couldn't reach the AI service. Please try again.");
  }
}

/** Builds knowledge entries from a public website: fetches the home page and a few linked pages. */
export async function importWebsite(
  workspaceId: string,
  url: string,
  maxPages = 8,
  guard: (u: string) => Promise<unknown> = async () => {},
) {
  const start = new URL(url);
  const seen = new Set<string>();
  const queue = [start.toString()];
  const items: { title: string; content: string }[] = [];
  let fetched = 0;
  while (queue.length && items.length < maxPages && fetched < maxPages * 3) {
    const next = queue.shift()!;
    if (seen.has(next)) continue;
    seen.add(next);
    try {
      await guard(next);
      fetched++;
      const r = await fetch(next, {
        headers: { "user-agent": "AmahLiveBot/1.0 (+https://live.amah.ai)" },
        signal: AbortSignal.timeout(8000),
        redirect: "manual",
      });
      if (r.status >= 300 && r.status < 400) {
        const loc = r.headers.get("location");
        if (loc) queue.unshift(new URL(loc, next).toString());
        continue;
      }
      if (!r.ok || !(r.headers.get("content-type") ?? "").includes("text/html")) continue;
      const html = await r.text();
      const title = (html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? next).trim();
      const text = html
        .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 6000);
      if (text.length > 80) items.push({ title, content: text });
      for (const m of html.matchAll(/href="([^"#]+)"/gi)) {
        try {
          const u = new URL(m[1], next);
          if (u.host === start.host && !/\.(png|jpe?g|gif|svg|pdf|zip|css|js)$/i.test(u.pathname)) queue.push(u.toString().split("#")[0]);
        } catch {}
      }
    } catch {}
  }
  if (items.length) {
    await db.knowledgeItem.createMany({ data: items.map((i) => ({ ...i, workspaceId, source: "website" })) });
  }
  return items.length;
}
