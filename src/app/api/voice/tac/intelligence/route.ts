import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { handleIntelligence } from "@/server/voice/intelligence";
import { intelligenceToken } from "@/server/voice/twiml";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Twilio Conversation Intelligence announces new results here (live during a call, and when it ends).
 * The address carries a per-business secret, and the body is only a doorbell: the results themselves are
 * read from Twilio's API with the business's own keys.
 */
export async function POST(req: Request) {
  const u = new URL(req.url);
  const w = u.searchParams.get("w") ?? "";
  if (!w || !same(u.searchParams.get("k") ?? "", intelligenceToken(w))) return new Response("Forbidden", { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { conversationId?: unknown };
  const conversationId = typeof body.conversationId === "string" && /^conv_conversation_[0-9a-z]{26}$/.test(body.conversationId) ? body.conversationId : null;
  const ws = conversationId ? await db.workspace.findUnique({ where: { id: w } }) : null;
  if (ws && conversationId) await handleIntelligence(ws, conversationId).catch((e) => console.warn("[intelligence]", e instanceof Error ? e.message : e));
  return new Response(null, { status: 204 });
}
