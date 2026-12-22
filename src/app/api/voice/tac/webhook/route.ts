import { createHash, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { verifyTwilioSignature } from "@/server/twilio";
import { voiceCreds } from "@/server/voice/creds";
import { agentFor } from "@/server/voice/tac";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Twilio Conversation Orchestrator reports a conversation's status here (active, inactive, closed),
 * so Agent Connect can let go of a finished call. Signed with the business's own Auth Token; the
 * JSON body is checked against the bodySHA256 Twilio puts in the signed URL.
 */
export async function POST(req: Request) {
  const u = new URL(req.url);
  const ws = await db.workspace.findUnique({ where: { id: u.searchParams.get("w") ?? "" } });
  const token = ws ? voiceCreds(ws)?.token : undefined;
  const raw = await req.text();
  const url = `${SITE_URL}${u.pathname}${u.search}`;
  if (!ws || !verifyTwilioSignature({}, req.headers.get("x-twilio-signature"), url, token)) return new Response("Invalid signature", { status: 403 });
  const hash = u.searchParams.get("bodySHA256");
  if (hash && !same(hash, createHash("sha256").update(raw).digest("hex"))) return new Response("Invalid body", { status: 403 });

  const agent = agentFor(ws);
  if (agent) {
    try {
      const { voice } = await agent;
      await voice.processWebhook(JSON.parse(raw || "{}"), req.headers.get("i-twilio-idempotency-token") ?? undefined);
    } catch (e) {
      console.warn("[tac] webhook", e instanceof Error ? e.message : e);
    }
  }
  return new Response(null, { status: 204 });
}
