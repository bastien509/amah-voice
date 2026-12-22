import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { voiceSettings } from "@/lib/voice-settings";
import { agentFor } from "@/server/voice/tac";
import { twiml, xml } from "@/server/voice/twiml";
import { forbidden, twilioRequest, voicemailTwiml } from "@/server/voice/webhook";

/**
 * Twilio calls this when the AI part of a call ends (Conversation Relay <Connect action>).
 * HandoffData tells us what the agent decided: transfer to a person, or hang up.
 */
export async function POST(req: Request) {
  const req0 = await twilioRequest(req);
  if (!req0) return forbidden();
  const p = req0.p;
  if (p.CallStatus === "completed") return twiml(""); // the caller already hung up

  const call = await db.call.findUnique({ where: { callSid: p.CallSid }, include: { workspace: true } });
  const ws = call?.workspace ?? null;
  const settings = ws ? voiceSettings(ws.voice) : null;
  // Agent Connect closes its side of the session; what happens next is still decided here.
  const agent = ws ? agentFor(ws) : null;
  if (agent) await agent.then(({ voice }) => voice.handleTwilioProviderCallback(p)).catch((e) => console.warn("[tac] action", e instanceof Error ? e.message : e));
  let handoff: { action?: string; summary?: string } = {};
  try {
    handoff = JSON.parse(p.HandoffData || "{}");
  } catch {}

  if (p.SessionStatus === "failed") {
    console.error("[voice] relay failed", p.ErrorCode, p.ErrorMessage);
    return voicemailTwiml(ws, "Sorry, we're having trouble with this call.");
  }

  if (handoff.action === "transfer" && ws && settings?.transferTo) {
    const callerId = call!.direction === "outbound" ? call!.fromNumber : call!.toNumber;
    const whisper = `${SITE_URL}/api/voice/whisper?w=${ws.id}&s=${encodeURIComponent((handoff.summary ?? "").slice(0, 300))}&b=${encodeURIComponent(ws.name)}`;
    await db.call.update({ where: { callSid: p.CallSid }, data: { status: "transferred" } });
    return twiml(
      `<Dial callerId="${xml(callerId)}" timeout="25" action="${xml(`${SITE_URL}/api/voice/dial-result?w=${ws.id}`)}">` +
        `<Number url="${xml(whisper)}">${xml(settings.transferTo)}</Number></Dial>`,
    );
  }
  return twiml("<Hangup/>");
}
