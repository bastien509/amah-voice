import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { planOf } from "@/lib/plans";
import { copilot, CopilotError } from "@/server/ai";

const Schema = z.object({
  conversationId: z.string().min(5).max(40),
  mode: z.enum(["suggest", "shorter", "friendlier", "fix", "kreyol", "french", "english"]),
  draft: z.string().max(4000).optional(),
});

// Simple per-workspace guard against runaway use: 300 Copilot calls per day.
const usage = new Map<string, { day: string; n: number }>();

export const POST = authed(async (req, { workspace }) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  if (!planOf(workspace.plan).copilot) return fail("AI Copilot is available on Starter and above.", 402);
  if (r.data.mode !== "suggest" && !r.data.draft?.trim()) return fail("Write a draft first, then ask Copilot to improve it.", 422);
  const conv = await db.conversation.findFirst({ where: { id: r.data.conversationId, workspaceId: workspace.id }, select: { id: true } });
  if (!conv) return fail("Conversation not found", 404);

  const day = new Date().toISOString().slice(0, 10);
  const u = usage.get(workspace.id);
  const n = u?.day === day ? u.n : 0;
  if (n >= 300) return fail("Copilot's daily limit is reached. It resets tomorrow.", 429);
  usage.set(workspace.id, { day, n: n + 1 });

  try {
    const text = await copilot(conv.id, r.data.mode, r.data.draft ?? "");
    return json({ text });
  } catch (e) {
    if (e instanceof CopilotError) return fail(e.message, e.message.includes("isn't configured") ? 503 : 502);
    throw e;
  }
});
