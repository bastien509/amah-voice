import { z } from "zod";
import { db } from "@/lib/db";
import { fail, json } from "@/lib/api";
import { allow } from "@/lib/rate-limit";
import { voiceSettings } from "@/lib/voice-settings";
import { emitAgents, msgDto } from "@/server/hub";
import { normalizePhone } from "@/server/twilio";
import { codeChannel, codeIsRight, lineRefusal, lookupLine, sendCode, trusted, TRUST_DAYS, verifyErrorText, verifyService } from "@/server/voice/callme";
import { placeCall } from "@/server/voice/numbers";
import { voiceCreds } from "@/server/voice/creds";
import { voiceBlocked } from "@/server/voice/webhook";

const Schema = z.object({
  key: z.string().min(8).max(64),
  clientId: z.string().min(8).max(64),
  phone: z.string().min(7).max(30),
  /** The code Twilio Verify sent to the phone (second step). */
  code: z.string().regex(/^\d{4,10}$/).optional(),
});

const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" };
export const OPTIONS = () => new Response(null, { status: 204, headers: cors });

/**
 * Website "Call me" button: the business's AI agent calls the visitor within seconds,
 * already knowing which page they're on. Only for verified (human) visitors, rate-limited.
 *
 * The visitor must prove the number is theirs, so nobody can make the AI ring someone else:
 * 1. { phone }: Twilio Lookup refuses toll-free, premium and other non-personal lines, then Twilio Verify
 *    texts a code (or calls a landline with it). Answer: { verify: true, channel }.
 * 2. { phone, code }: the code is checked with Twilio Verify, then the call is placed.
 * A number the same visitor confirmed in the last 30 days is called right away.
 */
export async function POST(req: Request) {
  const withCors = (r: Response) => {
    for (const [k, v] of Object.entries(cors)) r.headers.set(k, v);
    return r;
  };
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return withCors(fail("Invalid request", 400));
  }
  const p = Schema.safeParse(raw);
  if (!p.success) return withCors(fail("Invalid request", 400));
  const to = normalizePhone(p.data.phone);
  if (!to) return withCors(fail("Please enter your number with its country code, e.g. +1 809 555 0100.", 422));

  const ws = await db.workspace.findUnique({ where: { publicKey: p.data.key } });
  if (!ws) return withCors(fail("Not available", 404));
  const s = voiceSettings(ws.voice);
  if (!s.callMe || voiceBlocked(ws, s)) return withCors(fail("Calls aren't available right now. Please write to us instead.", 409));

  const visitor = await db.visitor.findUnique({ where: { workspaceId_clientId: { workspaceId: ws.id, clientId: p.data.clientId } } });
  if (!visitor?.verifiedAt) return withCors(fail("Please try again in a moment.", 409));
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const c = voiceCreds(ws)!;

  let confirmed: "now" | "before" = "before";
  if (!trusted(visitor, to)) {
    if (!p.data.code) {
      // Step 1: check the line, then send a code. Codes cost money and can be abused, so they're limited too.
      if (!allow(`callme:code:v:${visitor.id}`, 3, 10 * 60_000) || !allow(`callme:code:ip:${ip}`, 6, 60 * 60_000) || !allow(`callme:code:ws:${ws.id}`, 60, 60 * 60_000)) {
        return withCors(fail("You've asked for several codes. Please wait a few minutes, or write to us here.", 429));
      }
      const line = await lookupLine(c, to);
      const refused = lineRefusal(line);
      if (refused) return withCors(fail(refused, 422));
      const channel = codeChannel(line);
      try {
        await sendCode(c, await verifyService(c, ws), to, channel);
      } catch (e) {
        console.warn("[call-me] verify", e instanceof Error ? e.message : e);
        return withCors(fail(verifyErrorText(e), 422));
      }
      return withCors(json({ verify: true, channel }));
    }
    // Step 2: the code must be the one Twilio sent to this number.
    if (!allow(`callme:check:v:${visitor.id}`, 6, 10 * 60_000)) return withCors(fail("Too many tries. Please wait a few minutes, or write to us here.", 429));
    let right = false;
    try {
      right = await codeIsRight(c, await verifyService(c, ws), to, p.data.code);
    } catch (e) {
      console.warn("[call-me] verify check", e instanceof Error ? e.message : e);
      return withCors(fail("We couldn't check the code right now. Please try again.", 502));
    }
    if (!right) return withCors(fail("That code isn't right, or it has expired. Check the latest text and try again.", 422));
    await db.visitor.update({ where: { id: visitor.id }, data: { phone: to, phoneVerifiedAt: new Date() } });
    confirmed = "now";
  }

  if (!allow(`callme:v:${visitor.id}`, 2, 10 * 60_000) || !allow(`callme:ip:${ip}`, 4, 60 * 60_000) || !allow(`callme:ws:${ws.id}`, 30, 60 * 60_000)) {
    return withCors(fail("You've asked for a call recently. We'll call you shortly, or write to us here.", 429));
  }

  let conv = await db.conversation.findFirst({ where: { visitorId: visitor.id, status: "OPEN" }, orderBy: { lastMessageAt: "desc" } });
  conv ??= await db.conversation.create({ data: { workspaceId: ws.id, visitorId: visitor.id, channel: "PHONE" } });
  try {
    await placeCall(c, { from: s.number!, to, query: { w: ws.id, v: visitor.id, conv: conv.id } });
  } catch (e) {
    console.error("[voice] call-me failed", e instanceof Error ? e.message : e);
    return withCors(fail("We couldn't call that number. Please check it, or write to us here.", 502));
  }
  const how = confirmed === "now" ? "confirmed the number with a Twilio Verify code" : `confirmed it with a code in the last ${TRUST_DAYS} days`;
  const msg = await db.message.create({ data: { conversationId: conv.id, senderType: "SYSTEM", body: `📞 Visitor asked to be called on ${to} and ${how}. Calling now…` } });
  emitAgents(ws.id, "message:new", msgDto(msg));
  return withCors(json({ ok: true }));
}
