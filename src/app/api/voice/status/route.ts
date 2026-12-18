import { db } from "@/lib/db";
import { emitAgents, msgDto } from "@/server/hub";
import { forbidden, twilioRequest } from "@/server/voice/webhook";

const MISSED: Record<string, string> = {
  "no-answer": "didn't answer",
  busy: "was busy",
  failed: "couldn't be reached",
  canceled: "was canceled",
};

/** Call status from Twilio: records the real duration and notes "Call me" calls that didn't connect. */
export async function POST(req: Request) {
  const req0 = await twilioRequest(req);
  if (!req0) return forbidden();
  const p = req0.p;
  const call = await db.call.findUnique({ where: { callSid: p.CallSid } });
  if (call && p.CallDuration) {
    await db.call.update({
      where: { callSid: p.CallSid },
      data: {
        durationSec: Math.max(call.durationSec, Number(p.CallDuration)),
        // If the AI session was cut (e.g. a server restart), Twilio's final status still closes the record.
        ...(call.status === "in-progress" && p.CallStatus === "completed" ? { status: "completed", endedAt: call.endedAt ?? new Date() } : {}),
      },
    });
  }
  const conv = new URL(req.url).searchParams.get("conv");
  const w = new URL(req.url).searchParams.get("w");
  if (!call && conv && w && MISSED[p.CallStatus]) {
    const msg = await db.message.create({ data: { conversationId: conv, senderType: "SYSTEM", body: `📵 Call to ${p.To} ${MISSED[p.CallStatus]}.` } });
    emitAgents(w, "message:new", msgDto(msg));
  }
  return new Response("ok");
}
