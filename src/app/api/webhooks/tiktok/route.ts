import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { channelVisitor, ingestVisitorMessage } from "@/server/hub";
import { setting } from "@/server/config";

// TikTok Business Messaging webhook.
// Signature header format: "t=<timestamp>,s=<hex hmac-sha256 of `${t}.${body}`>" with the app's client secret.
function verify(raw: string, header: string | null, own?: string) {
  const secret = own || setting("TIKTOK_CLIENT_SECRET");
  if (!secret) return process.env.NODE_ENV !== "production";
  const parts = Object.fromEntries((header ?? "").split(",").map((kv) => kv.split("=") as [string, string]));
  if (!parts.t || !parts.s) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${parts.t}.${raw}`).digest("hex"));
  const got = Buffer.from(parts.s);
  return expected.length === got.length && timingSafeEqual(expected, got);
}

type Any = Record<string, unknown>;
const pick = (o: Any | undefined, ...keys: string[]) => {
  for (const k of keys) {
    const v = o?.[k];
    if (typeof v === "string" && v) return v;
  }
  return undefined;
};

export async function POST(req: Request) {
  const raw = await req.text();
  try {
    const p = JSON.parse(raw) as Any;
    const content = (typeof p.content === "string" ? JSON.parse(p.content) : p.content ?? p.data ?? p) as Any;
    const businessId = pick(content, "business_id", "to_user_id", "recipient_id") ?? pick(p, "user_openid", "business_id");
    const conversationId = pick(content, "conversation_id");
    const sender = (content.from_user ?? content.sender ?? {}) as Any;
    const text = pick((content.text ?? {}) as Any, "body") ?? pick(content, "text", "message");
    const msgId = pick(content, "message_id", "msg_id");
    if (!businessId || !conversationId || !text) {
      console.warn("[webhook:tiktok] unhandled payload", raw.slice(0, 500));
      return new Response("ok");
    }
    const ws = await db.workspace.findFirst({ where: { channels: { path: ["tiktok", "businessId"], equals: businessId } } });
    if (!ws) return new Response("ok");
    const own = (ws.channels as { tiktok?: { clientSecret?: string } }).tiktok?.clientSecret;
    if (!verify(raw, req.headers.get("tiktok-signature"), own)) return new Response("Bad signature", { status: 401 });
    const visitor = await channelVisitor(ws, "TIKTOK", conversationId, { name: pick(sender, "display_name", "username", "nickname") });
    await ingestVisitorMessage({ workspace: ws, visitor, channel: "TIKTOK", body: text, externalId: msgId ? `tt:${msgId}` : undefined });
  } catch (e) {
    console.error("[webhook:tiktok]", e);
  }
  return new Response("ok");
}
