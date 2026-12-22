import { db } from "@/lib/db";
import { voiceSettings } from "@/lib/voice-settings";
import { agentFor, TAC_WS_PATH } from "@/server/voice/tac";
import { relayTwiml, tacTwimlOptions, twiml } from "@/server/voice/twiml";
import { fallbackTwiml, forbidden, twilioRequest, voiceBlocked } from "@/server/voice/webhook";

/**
 * Twilio calls this when a call starts:
 * - inbound: someone dialed a business's Amah Voice number (matched by "To");
 * - outbound: the "Call me" call we placed (?w=workspace&v=visitor&conv=conversation).
 */
export async function POST(req: Request) {
  const req0 = await twilioRequest(req);
  if (!req0) return forbidden();
  const p = req0.p;
  const q = new URL(req.url).searchParams;

  const ws = req0.ws;
  if (!ws) return twiml(`<Say>Sorry, this number is not in service.</Say><Hangup/>`);
  const settings = voiceSettings(ws.voice);
  // Outbound ("Call me") calls come from the business number; inbound calls are to it.
  const outbound = p.Direction?.startsWith("outbound");
  const businessNumber = outbound ? p.From : p.To;

  if (voiceBlocked(ws, settings)) return fallbackTwiml(ws, settings, businessNumber);

  const knowledgeTitles = await db.knowledgeItem.findMany({ where: { workspaceId: ws.id }, select: { title: true }, take: 25 });
  const opts = {
    settings,
    business: ws.name,
    workspaceId: ws.id,
    callSid: p.CallSid,
    conversationId: q.get("conv") ?? undefined,
    visitorId: q.get("v") ?? undefined,
    // Brand and product words help speech recognition get names right.
    hints: [
      ws.name,
      ws.websiteUrl ? new URL(ws.websiteUrl.startsWith("http") ? ws.websiteUrl : `https://${ws.websiteUrl}`).hostname.replace(/^www\./, "") : "",
      settings.agentName,
      ...knowledgeTitles.map((k) => k.title),
    ],
    greeting: q.get("greet") ?? undefined,
  };

  // Twilio Agent Connect: Twilio builds the call's TwiML and records the call in Conversation Orchestrator,
  // with the customer as the customer even on a "Call me" call. If it fails, the call still goes through.
  const agent = agentFor(ws);
  if (agent) {
    try {
      const { voice } = await agent;
      const customer = outbound ? p.To : p.From;
      const xmlDoc = await voice.handleIncomingCall(
        { callSid: p.CallSid, from: customer, to: businessNumber, direction: p.Direction, extra: {} },
        { hostTwimlOptions: tacTwimlOptions({ ...opts, wsPath: TAC_WS_PATH }) },
      );
      return new Response(xmlDoc, { headers: { "content-type": "text/xml" } });
    } catch (e) {
      console.error("[tac] incoming call, falling back to Conversation Relay:", e instanceof Error ? e.message : e);
    }
  }
  return twiml(relayTwiml(opts));
}
