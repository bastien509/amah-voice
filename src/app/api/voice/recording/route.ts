import { db } from "@/lib/db";
import { channelVisitor, emitAgents, msgDto } from "@/server/hub";
import { pushToWorkspace } from "@/server/push";
import { forbidden, twilioRequest } from "@/server/voice/webhook";

/** A voicemail recording is ready: attach it to the caller's conversation and notify the team. */
export async function POST(req: Request) {
  const req0 = await twilioRequest(req);
  if (!req0) return forbidden();
  const p = req0.p;
  if (p.RecordingStatus !== "completed" || !p.RecordingSid) return new Response("ok");
  const ws = await db.workspace.findUnique({ where: { id: new URL(req.url).searchParams.get("w") ?? "" } });
  if (!ws) return new Response("ok");

  let call = await db.call.findUnique({ where: { callSid: p.CallSid } });
  let conversationId = call?.conversationId ?? null;
  if (!conversationId) {
    // A voicemail without an AI session (agent off or no minutes left): file it under the caller.
    const from = p.From || "";
    const visitor = await channelVisitor(ws, "PHONE", from.replace(/\D/g, "") || "unknown", { phone: from || undefined });
    const conv = await db.conversation.create({ data: { workspaceId: ws.id, visitorId: visitor.id, channel: "PHONE", unread: 1 } });
    conversationId = conv.id;
    call = await db.call.upsert({
      where: { callSid: p.CallSid },
      create: { workspaceId: ws.id, conversationId, callSid: p.CallSid, direction: "inbound", fromNumber: from, toNumber: p.To || "", status: "voicemail" },
      update: { conversationId, status: "voicemail" },
    });
  }
  await db.call.update({ where: { callSid: p.CallSid }, data: { recordingUrl: `/api/voice/recordings/${p.RecordingSid}`, status: "voicemail" } });
  const msg = await db.message.create({
    data: { conversationId, senderType: "SYSTEM", body: `🎙️ Voicemail (${p.RecordingDuration ?? "?"}s): /api/voice/recordings/${p.RecordingSid}` },
  });
  await db.conversation.update({ where: { id: conversationId }, data: { lastMessage: "🎙️ Voicemail", lastMessageAt: new Date(), unread: { increment: 1 } } });
  emitAgents(ws.id, "message:new", msgDto(msg));
  void pushToWorkspace(ws.id, { title: `🎙️ New voicemail on ${ws.name}`, body: "Tap to listen.", data: { type: "conversation", conversationId } });
  return new Response("ok");
}
